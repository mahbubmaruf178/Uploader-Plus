package automotion

import (
	"fmt"
	"path/filepath"
	"sync/atomic"
	"time"

	"uploaderplus/pkg/logger"
)

const (
	maxPendingDuplicatePrompts = 50
	pendingDuplicatePromptTTL  = 15 * time.Minute
)

var dupPromptSeq atomic.Uint64

// DuplicateUploadPrompt describes a duplicate upload awaiting user skip/upload confirmation.
type DuplicateUploadPrompt struct {
	ID             string    `json:"id"`
	FileName       string    `json:"file_name"`
	FilePath       string    `json:"file_path"`
	FileSize       int64     `json:"file_size"`
	Host           string    `json:"host"`
	AccountTitle   string    `json:"account_title"`
	FolderID       string    `json:"folder_id,omitempty"`
	ExistingStatus string    `json:"existing_status"`
	Source         string    `json:"source"`
	CreatedAt      time.Time `json:"created_at"`

	target        HostTarget
	subfolderName string
	deleteAfter   bool
	dedupKey      string
}

func (m *Manager) pruneExpiredDuplicatePromptsLocked(now time.Time) {
	kept := m.pendingDups[:0]
	for _, p := range m.pendingDups {
		if p != nil && now.Sub(p.CreatedAt) < pendingDuplicatePromptTTL {
			kept = append(kept, p)
		}
	}
	m.pendingDups = kept
}

func (m *Manager) recordDuplicatePrompt(cand scanCandidateMeta, target HostTarget, existingStatus, dedupKey string) *DuplicateUploadPrompt {
	now := time.Now()
	m.pendingDupMu.Lock()
	defer m.pendingDupMu.Unlock()
	m.pruneExpiredDuplicatePromptsLocked(now)
	for _, existing := range m.pendingDups {
		if existing.dedupKey == dedupKey {
			return nil
		}
	}
	p := &DuplicateUploadPrompt{
		ID: fmt.Sprintf("dup_%d_%d", now.UnixNano(), dupPromptSeq.Add(1)),
		FileName: filepath.Base(cand.absPath), FilePath: cand.absPath, FileSize: cand.size,
		Host: target.Host, AccountTitle: target.AccountTitle, FolderID: target.FolderID,
		ExistingStatus: existingStatus, Source: "AutoMotion", CreatedAt: now,
		target: target, subfolderName: cand.subfolderName, deleteAfter: cand.deleteAfterUpload, dedupKey: dedupKey,
	}
	m.pendingDups = append(m.pendingDups, p)
	if len(m.pendingDups) > maxPendingDuplicatePrompts {
		m.pendingDups = m.pendingDups[len(m.pendingDups)-maxPendingDuplicatePrompts:]
	}
	return p
}

func (m *Manager) broadcastDuplicatePrompts(prompts []*DuplicateUploadPrompt) {
	for _, p := range prompts {
		if p != nil {
			m.broadcast(EventDuplicateUpload, p)
		}
	}
}

// GetPendingDuplicatePrompts returns unexpired duplicate upload prompts awaiting user decision.
func (m *Manager) GetPendingDuplicatePrompts() []*DuplicateUploadPrompt {
	m.pendingDupMu.Lock()
	defer m.pendingDupMu.Unlock()
	m.pruneExpiredDuplicatePromptsLocked(time.Now())
	out := make([]*DuplicateUploadPrompt, len(m.pendingDups))
	copy(out, m.pendingDups)
	return out
}

func (m *Manager) popDuplicatePrompt(promptID string) *DuplicateUploadPrompt {
	m.pendingDupMu.Lock()
	defer m.pendingDupMu.Unlock()
	m.pruneExpiredDuplicatePromptsLocked(time.Now())
	for i, p := range m.pendingDups {
		if p.ID == promptID {
			m.pendingDups = append(m.pendingDups[:i], m.pendingDups[i+1:]...)
			return p
		}
	}
	return nil
}

// ResolveDuplicatePrompt skips or force-queues a pending AutoMotion duplicate upload prompt.
func (m *Manager) ResolveDuplicatePrompt(promptID string, allowUpload bool) (*AutoUploadTask, error) {
	p := m.popDuplicatePrompt(promptID)
	if p == nil {
		return nil, fmt.Errorf("duplicate upload prompt not found or expired")
	}
	if !allowUpload {
		logger.Infof("[AutoMotion] User skipped duplicate upload for %s -> %s (%s)", p.FilePath, p.Host, p.AccountTitle)
		return nil, nil
	}
	task := createQueuedTask(p.FilePath, p.FileSize, 0, 0, p.target, p.subfolderName, p.deleteAfter)
	m.tasksMu.Lock()
	m.prependTasksLocked([]*AutoUploadTask{task})
	m.pruneFinishedTasksLocked()
	m.tasksMu.Unlock()
	m.dispatchQueuedTasks([]*AutoUploadTask{task})
	return task.SnapshotPtr(), nil
}
