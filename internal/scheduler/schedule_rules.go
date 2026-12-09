package scheduler

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"sync"
	"time"

	"uploaderplus/pkg/logger"
)

const (
	ActionDefault   = "default"
	ActionThrottle  = "throttle"
	ActionUnlimited = "unlimited"
	ActionPause     = "pause"
	ActionResume    = "resume"
)

// ScheduleRule defines a recurring time window that controls download/upload speed limits
// or pauses/resumes the download queue.
type ScheduleRule struct {
	ID                 string `json:"id"`
	Name               string `json:"name"`
	Enabled            bool   `json:"enabled"`
	Days               []int  `json:"days"`                 // 0=Sun..6=Sat; empty means every day
	StartTime          string `json:"start_time"`           // "HH:MM" 24h local time
	EndTime            string `json:"end_time"`             // "HH:MM" 24h local time
	Action             string `json:"action"`               // throttle | unlimited | pause | resume
	DownloadLimitKBps  int64  `json:"download_limit_kbps"`  // used when action == throttle
	UploadLimitKBps    int64  `json:"upload_limit_kbps"`    // used when action == throttle
	MaxActiveDownloads int    `json:"max_active_downloads"` // 0 keeps default
}

// ScheduleConfig holds the persisted bandwidth & queue scheduler configuration.
type ScheduleConfig struct {
	Enabled bool           `json:"enabled"`
	Rules   []ScheduleRule `json:"rules"`
}

// ScheduleStatus describes the currently evaluated scheduler state.
type ScheduleStatus struct {
	Enabled              bool      `json:"enabled"`
	ActiveRuleID         string    `json:"active_rule_id,omitempty"`
	ActiveRuleName       string    `json:"active_rule_name,omitempty"`
	AppliedAction        string    `json:"applied_action"`
	AppliedDLBytesPerSec int64     `json:"applied_dl_bytes_per_sec"`
	AppliedULBytesPerSec int64     `json:"applied_ul_bytes_per_sec"`
	AppliedMaxActiveDL   int       `json:"applied_max_active_dl"`
	PausedBySchedule     bool      `json:"paused_by_schedule"`
	LastEvaluatedAt      time.Time `json:"last_evaluated_at"`
}

// WindowCallbacks decouples WindowScheduler from engine/config packages to prevent circular imports.
type WindowCallbacks struct {
	GetDefaults    func() (dlBps int64, ulBps int64, maxActiveDL int)
	ApplyLimits    func(dlBps int64, ulBps int64, maxActiveDL int)
	PauseAll       func(ctx context.Context) int
	ResumeAll      func(ctx context.Context) int
	OnStatusChange func(status ScheduleStatus)
}

// NormalizeScheduleConfig validates and normalizes rules in-place.
func NormalizeScheduleConfig(cfg ScheduleConfig) ScheduleConfig {
	out := ScheduleConfig{
		Enabled: cfg.Enabled,
		Rules:   make([]ScheduleRule, 0, len(cfg.Rules)),
	}
	for i, r := range cfg.Rules {
		r.ID = strings.TrimSpace(r.ID)
		if r.ID == "" {
			r.ID = fmt.Sprintf("rule_%d", i+1)
		}
		r.Name = strings.TrimSpace(r.Name)
		if r.Name == "" {
			r.Name = fmt.Sprintf("Window %d", i+1)
		}
		if _, err := parseClockMinutes(r.StartTime); err != nil {
			r.StartTime = "00:00"
		}
		if _, err := parseClockMinutes(r.EndTime); err != nil {
			r.EndTime = "07:00"
		}
		switch strings.ToLower(strings.TrimSpace(r.Action)) {
		case ActionThrottle, ActionUnlimited, ActionPause, ActionResume:
			r.Action = strings.ToLower(strings.TrimSpace(r.Action))
		default:
			r.Action = ActionThrottle
		}
		if r.DownloadLimitKBps < 0 {
			r.DownloadLimitKBps = 0
		}
		if r.UploadLimitKBps < 0 {
			r.UploadLimitKBps = 0
		}
		if r.MaxActiveDownloads < 0 {
			r.MaxActiveDownloads = 0
		}
		if r.MaxActiveDownloads > 50 {
			r.MaxActiveDownloads = 50
		}
		// Deduplicate and clamp days to [0..6]
		if len(r.Days) > 0 {
			seen := make(map[int]bool, len(r.Days))
			cleanDays := make([]int, 0, len(r.Days))
			for _, d := range r.Days {
				if d >= 0 && d <= 6 && !seen[d] {
					seen[d] = true
					cleanDays = append(cleanDays, d)
				}
			}
			r.Days = cleanDays
		}
		out.Rules = append(out.Rules, r)
	}
	return out
}

func parseClockMinutes(hhmm string) (int, error) {
	parts := strings.Split(strings.TrimSpace(hhmm), ":")
	if len(parts) != 2 {
		return 0, fmt.Errorf("invalid time %q", hhmm)
	}
	h, err1 := strconv.Atoi(parts[0])
	m, err2 := strconv.Atoi(parts[1])
	if err1 != nil || err2 != nil || h < 0 || h > 23 || m < 0 || m > 59 {
		return 0, fmt.Errorf("invalid time %q", hhmm)
	}
	return h*60 + m, nil
}

func containsWeekday(days []int, wd time.Weekday) bool {
	if len(days) == 0 {
		return true
	}
	target := int(wd)
	for _, d := range days {
		if d == target {
			return true
		}
	}
	return false
}

// MatchRuleAt returns the first enabled rule matching `now`, or nil if none match.
// Supports overnight windows such as 23:00 -> 07:00 cleanly.
func MatchRuleAt(cfg ScheduleConfig, now time.Time) *ScheduleRule {
	if !cfg.Enabled {
		return nil
	}
	curMin := now.Hour()*60 + now.Minute()
	today := now.Weekday()
	yesterday := (today + 6) % 7

	for i := range cfg.Rules {
		r := cfg.Rules[i]
		if !r.Enabled {
			continue
		}
		startMin, err1 := parseClockMinutes(r.StartTime)
		endMin, err2 := parseClockMinutes(r.EndTime)
		if err1 != nil || err2 != nil {
			continue
		}

		matched := false
		if startMin == endMin {
			// Full 24h window on matching days
			matched = containsWeekday(r.Days, today)
		} else if startMin < endMin {
			// Same-day window [start, end)
			matched = containsWeekday(r.Days, today) && curMin >= startMin && curMin < endMin
		} else {
			// Overnight window: [start, 24:00) on today OR [00:00, end) started yesterday
			if curMin >= startMin && containsWeekday(r.Days, today) {
				matched = true
			} else if curMin < endMin && containsWeekday(r.Days, yesterday) {
				matched = true
			}
		}

		if matched {
			cp := r
			return &cp
		}
	}
	return nil
}

// WindowScheduler periodically evaluates bandwidth & queue schedule windows.
type WindowScheduler struct {
	mu               sync.RWMutex
	cfg              ScheduleConfig
	status           ScheduleStatus
	callbacks        WindowCallbacks
	pausedBySchedule bool
	lastSignature    string
	tickInterval     time.Duration
}

// NewWindowScheduler constructs a time-window scheduler.
func NewWindowScheduler(cb WindowCallbacks) *WindowScheduler {
	return &WindowScheduler{
		callbacks:    cb,
		tickInterval: 30 * time.Second,
		status: ScheduleStatus{
			AppliedAction: ActionDefault,
		},
	}
}

// Start runs the evaluation loop until ctx is canceled.
func (ws *WindowScheduler) Start(ctx context.Context) {
	ws.EvaluateAt(ctx, time.Now())

	ticker := time.NewTicker(ws.tickInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case now := <-ticker.C:
			ws.EvaluateAt(ctx, now)
		}
	}
}

// GetConfig returns a snapshot of the current schedule configuration.
func (ws *WindowScheduler) GetConfig() ScheduleConfig {
	ws.mu.RLock()
	defer ws.mu.RUnlock()
	cp := ScheduleConfig{
		Enabled: ws.cfg.Enabled,
		Rules:   make([]ScheduleRule, len(ws.cfg.Rules)),
	}
	for i, r := range ws.cfg.Rules {
		r.Days = append([]int(nil), r.Days...)
		cp.Rules[i] = r
	}
	return cp
}

// GetStatus returns the latest evaluated status.
func (ws *WindowScheduler) GetStatus() ScheduleStatus {
	ws.mu.RLock()
	defer ws.mu.RUnlock()
	return ws.status
}

// UpdateConfig replaces the active schedule config and immediately evaluates it.
func (ws *WindowScheduler) UpdateConfig(ctx context.Context, cfg ScheduleConfig) ScheduleStatus {
	norm := NormalizeScheduleConfig(cfg)
	ws.mu.Lock()
	ws.cfg = norm
	ws.lastSignature = "" // Force re-application
	ws.mu.Unlock()
	return ws.EvaluateAt(ctx, time.Now())
}

// EvaluateAt evaluates schedule rules at `now`, applies bandwidth/queue transitions if changed,
// and returns the updated ScheduleStatus.
func (ws *WindowScheduler) EvaluateAt(ctx context.Context, now time.Time) ScheduleStatus {
	ws.mu.Lock()
	cfg := ws.cfg
	cb := ws.callbacks
	prevPaused := ws.pausedBySchedule
	prevSig := ws.lastSignature
	ws.mu.Unlock()

	var defDL, defUL int64
	var defMaxActive int
	if cb.GetDefaults != nil {
		defDL, defUL, defMaxActive = cb.GetDefaults()
	}

	matched := MatchRuleAt(cfg, now)

	status := ScheduleStatus{
		Enabled:              cfg.Enabled,
		AppliedAction:        ActionDefault,
		AppliedDLBytesPerSec: defDL,
		AppliedULBytesPerSec: defUL,
		AppliedMaxActiveDL:   defMaxActive,
		PausedBySchedule:     false,
		LastEvaluatedAt:      now,
	}

	sig := fmt.Sprintf("default:%d:%d:%d", defDL, defUL, defMaxActive)
	shouldPause := false
	shouldResume := false

	if matched != nil {
		status.ActiveRuleID = matched.ID
		status.ActiveRuleName = matched.Name
		status.AppliedAction = matched.Action

		maxActive := defMaxActive
		if matched.MaxActiveDownloads > 0 {
			maxActive = matched.MaxActiveDownloads
		}
		status.AppliedMaxActiveDL = maxActive

		switch matched.Action {
		case ActionUnlimited:
			status.AppliedDLBytesPerSec = 0
			status.AppliedULBytesPerSec = 0
			if prevPaused {
				shouldResume = true
			}
		case ActionThrottle:
			status.AppliedDLBytesPerSec = matched.DownloadLimitKBps * 1024
			status.AppliedULBytesPerSec = matched.UploadLimitKBps * 1024
			if prevPaused {
				shouldResume = true
			}
		case ActionPause:
			status.PausedBySchedule = true
			shouldPause = true
		case ActionResume:
			status.AppliedDLBytesPerSec = defDL
			status.AppliedULBytesPerSec = defUL
			shouldResume = true
		}

		sig = fmt.Sprintf("rule:%s:%s:%d:%d:%d",
			matched.ID, matched.Action, status.AppliedDLBytesPerSec, status.AppliedULBytesPerSec, status.AppliedMaxActiveDL)
	} else if prevPaused {
		// Exited a pause window or scheduler was disabled while paused
		shouldResume = true
	}

	changed := sig != prevSig
	if changed {
		if shouldPause && cb.PauseAll != nil {
			n := cb.PauseAll(ctx)
			logger.Infof("[Scheduler] Window %q activated (pause): paused %d task(s)", status.ActiveRuleName, n)
		} else {
			if cb.ApplyLimits != nil {
				cb.ApplyLimits(status.AppliedDLBytesPerSec, status.AppliedULBytesPerSec, status.AppliedMaxActiveDL)
			}
			if shouldResume && cb.ResumeAll != nil {
				n := cb.ResumeAll(ctx)
				logger.Infof("[Scheduler] Resumed %d task(s) (action=%s)", n, status.AppliedAction)
			}
		}
	}

	ws.mu.Lock()
	ws.status = status
	ws.pausedBySchedule = status.PausedBySchedule
	ws.lastSignature = sig
	ws.mu.Unlock()

	if changed && cb.OnStatusChange != nil {
		cb.OnStatusChange(status)
	}

	return status
}
