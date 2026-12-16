package api

import (
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"time"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/config"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/internal/notifications"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

func getUploadURLForHost(hosts *host_regiester.HostsConfig, hostname string) string {
	if svc, err := host_regiester.GetServiceConfig(hosts, hostname); err == nil && svc != nil {
		return svc.UploadURL
	}
	return ""
}

func handleExportHostConfig(c *sockr.Ctx) {
	hosts, err := config.GetAllHostConfig()
	if err != nil {
		logger.Errorf("[Host] handleExportHostConfig: config.GetAllHostConfig failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	selectedHosts := sockr.PayloadAs[[]any](c.Payload, "hosts")
	var exportData any = hosts

	if len(selectedHosts) > 0 {
		filtered := make(map[string]host_regiester.ServiceConfig)
		for _, raw := range selectedHosts {
			hName, ok := raw.(string)
			if !ok {
				continue
			}
			hLower := strings.ToLower(strings.TrimSpace(hName))
			if slicePtr, sErr := host_regiester.GetServiceUploadsSlice(hosts, hLower); sErr == nil && slicePtr != nil {
				filtered[hLower] = host_regiester.ServiceConfig{
					UploadURL: getUploadURLForHost(hosts, hLower),
					Upload:    *slicePtr,
				}
			}
		}
		exportData = filtered
	}

	timestamp := time.Now().Format("2006-01-02_150405")
	filename := fmt.Sprintf("uploaderplus-hosts-%s.json", timestamp)

	c.Write(sockr.Msg{
		"status":      "ok",
		"filename":    filename,
		"exported_at": time.Now().UTC().Format(time.RFC3339),
		"config":      exportData,
	})
}

func handleImportHostConfig(c *sockr.Ctx) {
	mode := strings.ToLower(strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "mode")))
	if mode == "" {
		mode = "merge" // default: merge new & update existing
	}

	parsedMap, err := parseHostImportPayload(c)
	if err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	selectedHosts := parseImportSelectedHosts(c)
	selectedAccounts := parseImportSelectedAccounts(c)

	currentHosts, err := config.GetAllHostConfig()
	if err != nil {
		logger.Errorf("[Host] handleImportHostConfig: config.GetAllHostConfig failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": fmt.Sprintf("failed to load current host config: %v", err)})
		return
	}

	totalImported, affectedHosts := applyHostConfigImport(currentHosts, parsedMap, mode, selectedHosts, selectedAccounts)

	if err := config.SaveHostConfig(currentHosts); err != nil {
		logger.Errorf("[Host] handleImportHostConfig: config.SaveHostConfig failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": fmt.Sprintf("failed to save imported config: %v", err)})
		return
	}

	notifyHostConfigImported(c, currentHosts, mode, totalImported, affectedHosts)
}

func parseHostImportPayload(c *sockr.Ctx) (map[string]json.RawMessage, error) {
	var rawData []byte
	if rawStr := sockr.PayloadAs[string](c.Payload, "raw_json"); strings.TrimSpace(rawStr) != "" {
		rawData = []byte(rawStr)
	} else if c.Payload != nil && c.Payload.Data != nil && c.Payload.Data["config"] != nil {
		var mErr error
		rawData, mErr = json.Marshal(c.Payload.Data["config"])
		if mErr != nil {
			logger.Errorf("[Host] handleImportHostConfig: json.Marshal failed: %v", mErr)
			return nil, fmt.Errorf("invalid config payload: %v", mErr)
		}
	} else if c.Payload != nil && c.Payload.Data != nil {
		var mErr error
		rawData, mErr = json.Marshal(c.Payload.Data)
		if mErr != nil {
			logger.Errorf("[Host] handleImportHostConfig: json.Marshal failed: %v", mErr)
			return nil, fmt.Errorf("invalid payload: %v", mErr)
		}
	}

	var parsedMap map[string]json.RawMessage
	if err := json.Unmarshal(rawData, &parsedMap); err != nil {
		logger.Errorf("[Host] handleImportHostConfig: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("invalid host config JSON: %v", err)
	}
	return parsedMap, nil
}

func parseImportSelectedHosts(c *sockr.Ctx) map[string]bool {
	selectedHostsSet := make(map[string]bool)
	if rawSelected := sockr.PayloadAs[[]any](c.Payload, "selected_hosts"); len(rawSelected) > 0 {
		for _, item := range rawSelected {
			if s, ok := item.(string); ok && strings.TrimSpace(s) != "" {
				selectedHostsSet[strings.ToLower(strings.TrimSpace(s))] = true
			}
		}
	}
	return selectedHostsSet
}

func parseImportSelectedAccounts(c *sockr.Ctx) map[string]map[string]bool {
	selectedAccountsMap := make(map[string]map[string]bool)
	if c.Payload == nil || c.Payload.Data == nil {
		return selectedAccountsMap
	}
	rawAccs, ok := c.Payload.Data["selected_accounts"].(map[string]any)
	if !ok {
		return selectedAccountsMap
	}
	for hName, listRaw := range rawAccs {
		hLower := strings.ToLower(strings.TrimSpace(hName))
		if list, ok := listRaw.([]any); ok {
			accountSet := make(map[string]bool)
			for _, a := range list {
				if aStr, ok := a.(string); ok && strings.TrimSpace(aStr) != "" {
					accountSet[strings.ToLower(strings.TrimSpace(aStr))] = true
				}
			}
			selectedAccountsMap[hLower] = accountSet
		}
	}
	return selectedAccountsMap
}

func isImportMetadataKey(hLower string) bool {
	switch hLower {
	case "status", "message", "filename", "exported_at", "mode", "selected_hosts", "selected_accounts":
		return true
	default:
		return false
	}
}

func decodeHostImportEntries(rawMsg json.RawMessage) []host_regiester.UploadConfig {
	var svc host_regiester.ServiceConfig
	if uErr := json.Unmarshal(rawMsg, &svc); uErr == nil && (len(svc.Upload) > 0 || svc.UploadURL != "") {
		return svc.Upload
	}
	var directUploads []host_regiester.UploadConfig
	if dErr := json.Unmarshal(rawMsg, &directUploads); dErr == nil && len(directUploads) > 0 {
		return directUploads
	}
	return nil
}

func applyHostConfigImport(
	currentHosts *host_regiester.HostsConfig,
	parsedMap map[string]json.RawMessage,
	mode string,
	selectedHosts map[string]bool,
	selectedAccounts map[string]map[string]bool,
) (int, map[string]int) {
	totalImported := 0
	affectedHosts := make(map[string]int)

	for key, rawMsg := range parsedMap {
		hLower := strings.ToLower(strings.TrimSpace(key))
		if isImportMetadataKey(hLower) {
			continue
		}
		if len(selectedHosts) > 0 && !selectedHosts[hLower] {
			continue
		}

		targetSlicePtr, sErr := host_regiester.GetServiceUploadsSlice(currentHosts, hLower)
		if sErr != nil || targetSlicePtr == nil {
			continue
		}

		uploads := decodeHostImportEntries(rawMsg)
		if len(uploads) == 0 {
			continue
		}

		accountsToProcess := filterImportAccounts(uploads, selectedAccounts[hLower])
		if len(accountsToProcess) == 0 {
			continue
		}

		mergeOrReplaceHostAccounts(targetSlicePtr, accountsToProcess, mode)
		affectedHosts[hLower] = len(accountsToProcess)
		totalImported += len(accountsToProcess)
		cache.InvalidateHostAccountCache(hLower, "")
	}
	return totalImported, affectedHosts
}

func filterImportAccounts(uploads []host_regiester.UploadConfig, allowedAccounts map[string]bool) []host_regiester.UploadConfig {
	var filtered []host_regiester.UploadConfig
	for _, acc := range uploads {
		cleanTitle := strings.TrimSpace(acc.Title)
		if cleanTitle == "" {
			continue
		}
		if len(allowedAccounts) > 0 && !allowedAccounts[strings.ToLower(cleanTitle)] {
			continue
		}
		filtered = append(filtered, acc)
	}
	return filtered
}

func mergeOrReplaceHostAccounts(targetSlicePtr *[]host_regiester.UploadConfig, accountsToProcess []host_regiester.UploadConfig, mode string) {
	if mode == "replace" {
		*targetSlicePtr = accountsToProcess
		return
	}
	existing := *targetSlicePtr
	for _, newAcc := range accountsToProcess {
		foundIdx := -1
		for idx, curAcc := range existing {
			if strings.EqualFold(strings.TrimSpace(curAcc.Title), strings.TrimSpace(newAcc.Title)) {
				foundIdx = idx
				break
			}
		}
		if foundIdx >= 0 {
			existing[foundIdx] = newAcc
		} else {
			existing = append(existing, newAcc)
		}
	}
	*targetSlicePtr = existing
}

func notifyHostConfigImported(c *sockr.Ctx, currentHosts *host_regiester.HostsConfig, mode string, totalImported int, affectedHosts map[string]int) {
	c.BroadcastEvent("host/config-updated", sockr.Msg{
		"event": "host/config-updated",
		"hosts": currentHosts,
	})

	var hostSummaries []string
	for h, count := range affectedHosts {
		hostSummaries = append(hostSummaries, fmt.Sprintf("%s (%d)", h, count))
	}
	sort.Strings(hostSummaries)

	logger.Infof("[Host] Config imported successfully: %d account(s) across hosts: %s (mode: %s)",
		totalImported, strings.Join(hostSummaries, ", "), mode)

	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategorySystem,
		Severity:    notifications.SeveritySuccess,
		Title:       "Host Accounts Imported",
		Message:     fmt.Sprintf("Imported %d account(s) across %d provider(s) (%s mode): %s.", totalImported, len(affectedHosts), mode, strings.Join(hostSummaries, ", ")),
		ActionLabel: "Open Host Manager",
		ActionHref:  "/host",
		Metadata: map[string]any{
			"resource":       "host",
			"action":         "import",
			"mode":           mode,
			"total_imported": totalImported,
		},
	})

	c.Write(sockr.Msg{
		"status":         "ok",
		"message":        fmt.Sprintf("Imported %d account(s) across %d host provider(s)", totalImported, len(affectedHosts)),
		"total_imported": totalImported,
		"affected_hosts": affectedHosts,
		"mode":           mode,
		"hosts":          currentHosts,
	})
}
