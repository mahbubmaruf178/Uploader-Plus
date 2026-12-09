package automotion

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"uploaderplus/internal/persistence"
	"uploaderplus/pkg/logger"
)

var (
	configPath = DefaultConfigPath
	cfgLock    sync.RWMutex
	currConfig *Config
)

// Config represents the AutoMotion automation settings stored in automotion.json.
// Only Targets is serialized to JSON; top-level fields are kept in-memory for backward compatibility.
type Config struct {
	Targets      []HostTarget `json:"targets"`
	Enabled      bool         `json:"-"`
	Hosts        []string     `json:"-"`
	Host         string       `json:"-"`
	AccountTitle string       `json:"-"`
	Extensions   []string     `json:"-"`
	FolderID     string       `json:"-"`
}

type rawTargetJSON struct {
	Enabled              *bool    `json:"enabled"`
	Host                 string   `json:"host"`
	AccountTitle         string   `json:"account_title"`
	FolderID             string   `json:"folder_id"`
	Extensions           []string `json:"extensions"`
	RotateAccounts       bool     `json:"rotate_accounts,omitempty"`
	FallbackHost         string   `json:"fallback_host,omitempty"`
	FallbackAccountTitle string   `json:"fallback_account_title,omitempty"`
	FallbackFolderID     string   `json:"fallback_folder_id,omitempty"`
}

type rawConfigJSON struct {
	Targets      []rawTargetJSON `json:"targets"`
	Enabled      *bool           `json:"enabled"`
	Hosts        []string        `json:"hosts"`
	Host         string          `json:"host"`
	AccountTitle string          `json:"account_title"`
	Extensions   []string        `json:"extensions"`
	FolderID     string          `json:"folder_id"`
}

// UnmarshalJSON parses both the new {"targets": [...]} format and legacy top-level fields.
func (c *Config) UnmarshalJSON(data []byte) error {
	var raw rawConfigJSON
	if err := json.Unmarshal(data, &raw); err != nil {
		logger.Errorf("[AutoMotion] Config.UnmarshalJSON: json.Unmarshal failed: %v", err)
		return err
	}

	topEnabled := true
	if raw.Enabled != nil {
		topEnabled = *raw.Enabled
	}
	c.Enabled = topEnabled
	c.Hosts = raw.Hosts
	c.Host = raw.Host
	c.AccountTitle = raw.AccountTitle
	c.Extensions = raw.Extensions
	c.FolderID = raw.FolderID

	c.Targets = nil
	anyTargetEnabled := false
	for _, rt := range raw.Targets {
		tEnabled := topEnabled
		if rt.Enabled != nil {
			tEnabled = *rt.Enabled
		}
		if tEnabled {
			anyTargetEnabled = true
		}
		exts := rt.Extensions
		if len(exts) == 0 && len(raw.Extensions) > 0 {
			exts = append([]string(nil), raw.Extensions...)
		}
		c.Targets = append(c.Targets, HostTarget{
			Enabled:              tEnabled,
			Host:                 rt.Host,
			AccountTitle:         rt.AccountTitle,
			FolderID:             rt.FolderID,
			Extensions:           exts,
			RotateAccounts:       rt.RotateAccounts,
			FallbackHost:         strings.ToLower(strings.TrimSpace(rt.FallbackHost)),
			FallbackAccountTitle: strings.TrimSpace(rt.FallbackAccountTitle),
			FallbackFolderID:     strings.TrimSpace(rt.FallbackFolderID),
		})
	}
	if len(c.Targets) > 0 && raw.Enabled == nil {
		c.Enabled = anyTargetEnabled
	}
	return nil
}

// DefaultExtensions returns the default file extensions list.
func DefaultExtensions() []string {
	return []string{"mp4", "mp5", "mkv", "mp3"}
}

// DefaultConfig returns recommended default settings.
func DefaultConfig() Config {
	defExts := DefaultExtensions()
	return Config{
		Targets: []HostTarget{
			{
				Enabled:      true,
				Host:         DefaultHost,
				AccountTitle: resolveDefaultAccountTitle(DefaultHost, ""),
				FolderID:     "",
				Extensions:   append([]string(nil), defExts...),
			},
		},
		Enabled:      true,
		Host:         DefaultHost,
		AccountTitle: resolveDefaultAccountTitle(DefaultHost, ""),
		Extensions:   append([]string(nil), defExts...),
		FolderID:     "",
	}
}

func cleanExtensionsList(exts []string, fallback []string) []string {
	var cleanExts []string
	seen := make(map[string]bool)
	for _, ext := range exts {
		clean := strings.ToLower(strings.TrimSpace(strings.TrimPrefix(ext, ".")))
		if clean != "" && !seen[clean] {
			seen[clean] = true
			cleanExts = append(cleanExts, clean)
		}
	}
	if len(cleanExts) == 0 {
		for _, ext := range fallback {
			clean := strings.ToLower(strings.TrimSpace(strings.TrimPrefix(ext, ".")))
			if clean != "" && !seen[clean] {
				seen[clean] = true
				cleanExts = append(cleanExts, clean)
			}
		}
	}
	if len(cleanExts) == 0 {
		cleanExts = DefaultExtensions()
	}
	return cleanExts
}

// GetTargets returns the normalized list of host targets from the config,
// falling back to legacy single-host fields if Targets is empty.
func (c *Config) GetTargets() []HostTarget {
	if c == nil {
		return nil
	}
	fallbackExts := cleanExtensionsList(c.Extensions, DefaultExtensions())

	var out []HostTarget
	anyExplicitlyEnabled := false
	for _, t := range c.Targets {
		if t.Enabled {
			anyExplicitlyEnabled = true
			break
		}
	}
	for _, t := range c.Targets {
		h := strings.ToLower(strings.TrimSpace(t.Host))
		if h != "" {
			enabled := t.Enabled
			if !anyExplicitlyEnabled && c.Enabled {
				enabled = true
			}
			fbHost := strings.ToLower(strings.TrimSpace(t.FallbackHost))
			fbAcc := strings.TrimSpace(t.FallbackAccountTitle)
			if fbHost != "" && fbAcc == "" {
				fbAcc = resolveDefaultAccountTitle(fbHost, "")
			}
			out = append(out, HostTarget{
				Enabled:              enabled,
				Host:                 h,
				AccountTitle:         resolveDefaultAccountTitle(h, t.AccountTitle),
				FolderID:             strings.TrimSpace(t.FolderID),
				Extensions:           cleanExtensionsList(t.Extensions, fallbackExts),
				RotateAccounts:       t.RotateAccounts,
				FallbackHost:         fbHost,
				FallbackAccountTitle: fbAcc,
				FallbackFolderID:     strings.TrimSpace(t.FallbackFolderID),
			})
		}
	}
	if len(out) > 0 {
		return out
	}

	for _, hName := range c.Hosts {
		h := strings.ToLower(strings.TrimSpace(hName))
		if h != "" {
			out = append(out, HostTarget{
				Enabled:      c.Enabled,
				Host:         h,
				AccountTitle: resolveDefaultAccountTitle(h, c.AccountTitle),
				FolderID:     strings.TrimSpace(c.FolderID),
				Extensions:   append([]string(nil), fallbackExts...),
			})
		}
	}
	if len(out) > 0 {
		return out
	}

	h := strings.ToLower(strings.TrimSpace(c.Host))
	if h == "" {
		return []HostTarget{}
	}
	return []HostTarget{
		{
			Enabled:      c.Enabled,
			Host:         h,
			AccountTitle: resolveDefaultAccountTitle(h, c.AccountTitle),
			FolderID:     strings.TrimSpace(c.FolderID),
			Extensions:   append([]string(nil), fallbackExts...),
		},
	}
}

func extensionsEqual(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func normalizeConfig(cfg *Config) {
	if cfg == nil {
		return
	}

	if len(cfg.Targets) == 0 && cfg.Host != "" {
		cfg.Targets = []HostTarget{
			{
				Enabled:      cfg.Enabled,
				Host:         strings.ToLower(strings.TrimSpace(cfg.Host)),
				AccountTitle: strings.TrimSpace(cfg.AccountTitle),
				FolderID:     strings.TrimSpace(cfg.FolderID),
				Extensions:   cleanExtensionsList(cfg.Extensions, DefaultExtensions()),
			},
		}
	} else if len(cfg.Targets) == 1 && cfg.Host != "" {
		normTopExts := cleanExtensionsList(cfg.Extensions, cfg.Targets[0].Extensions)
		normTargetExts := cleanExtensionsList(cfg.Targets[0].Extensions, DefaultExtensions())
		if strings.ToLower(strings.TrimSpace(cfg.Targets[0].Host)) != strings.ToLower(strings.TrimSpace(cfg.Host)) ||
			cfg.Targets[0].AccountTitle != cfg.AccountTitle ||
			cfg.Targets[0].FolderID != cfg.FolderID ||
			(len(cfg.Extensions) > 0 && !extensionsEqual(normTopExts, normTargetExts)) {
			cfg.Targets[0] = HostTarget{
				Enabled:      cfg.Enabled,
				Host:         strings.ToLower(strings.TrimSpace(cfg.Host)),
				AccountTitle: strings.TrimSpace(cfg.AccountTitle),
				FolderID:     strings.TrimSpace(cfg.FolderID),
				Extensions:   normTopExts,
			}
		}
	}

	targets := cfg.GetTargets()
	cfg.Targets = targets
	cfg.Hosts = nil

	if len(targets) > 0 {
		anyEnabled := false
		for _, t := range targets {
			if t.Enabled {
				anyEnabled = true
				break
			}
		}
		cfg.Enabled = anyEnabled
		cfg.Host = targets[0].Host
		cfg.AccountTitle = targets[0].AccountTitle
		cfg.FolderID = targets[0].FolderID
		cfg.Extensions = append([]string(nil), targets[0].Extensions...)
	} else {
		cfg.Enabled = false
		cfg.Host = ""
		cfg.AccountTitle = ""
		cfg.FolderID = ""
		cfg.Extensions = cleanExtensionsList(cfg.Extensions, DefaultExtensions())
	}
}

// SetConfigPath overrides default config file path (useful in tests).
func SetConfigPath(path string) {
	cfgLock.Lock()
	defer cfgLock.Unlock()
	configPath = path
	currConfig = nil
}

func cloneConfig(src *Config) *Config {
	if src == nil {
		return nil
	}
	cp := *src
	if src.Targets != nil {
		cp.Targets = make([]HostTarget, len(src.Targets))
		for i, t := range src.Targets {
			cp.Targets[i] = t
			if t.Extensions != nil {
				cp.Targets[i].Extensions = make([]string, len(t.Extensions))
				copy(cp.Targets[i].Extensions, t.Extensions)
			}
		}
	}
	if src.Extensions != nil {
		cp.Extensions = make([]string, len(src.Extensions))
		copy(cp.Extensions, src.Extensions)
	}
	return &cp
}

// LoadConfig reads automotion configuration directly from SQLite automation_targets & automation_extensions tables.
// Falls back to legacy automotion.json only for one-time migration when SQLite has not been populated yet,
// or when running without a SQLite database (e.g. isolated unit tests).
func LoadConfig() (*Config, error) {
	cfgLock.Lock()
	defer cfgLock.Unlock()

	// 1. SQLite is the single source of truth whenever the shared database is initialized.
	if persistence.GetSharedDB() != nil {
		val, err := persistence.GetAutoMotionConfig()
		if err == nil && val != "" {
			var cfg Config
			if err := json.Unmarshal([]byte(val), &cfg); err != nil {
				logger.Errorf("[AutoMotion] LoadConfig: json.Unmarshal from SQLite failed: %v", err)
				return nil, fmt.Errorf("failed to parse automotion config from SQLite: %w", err)
			}
			normalizeConfig(&cfg)
			currConfig = &cfg
			return cloneConfig(currConfig), nil
		}

		// One-time migration from legacy automotion.json if SQLite has never been populated.
		path := configPath
		if data, readErr := os.ReadFile(path); readErr == nil {
			var cfg Config
			if unmarshalErr := json.Unmarshal(data, &cfg); unmarshalErr == nil {
				normalizeConfig(&cfg)
				if raw, mErr := json.Marshal(cfg); mErr == nil {
					if saveErr := persistence.SaveAutoMotionConfig(string(raw)); saveErr == nil {
						logger.Infof("[Storage] Migrated legacy %s into SQLite automation_targets table", path)
					}
				}
				currConfig = &cfg
				return cloneConfig(currConfig), nil
			}
		}

		// No legacy file: seed defaults into SQLite directly (without creating automotion.json).
		def := DefaultConfig()
		normalizeConfig(&def)
		if raw, mErr := json.Marshal(def); mErr == nil {
			if saveErr := persistence.SaveAutoMotionConfig(string(raw)); saveErr != nil {
				logger.Errorf("[AutoMotion] LoadConfig: persistence.SaveAutoMotionConfig failed: %v", saveErr)
			}
		}
		currConfig = &def
		return cloneConfig(currConfig), nil
	}

	// 2. File-based fallback when running without SQLite (unit tests).
	if currConfig != nil {
		return cloneConfig(currConfig), nil
	}

	path := configPath
	if _, err := os.Stat(path); os.IsNotExist(err) {
		def := DefaultConfig()
		normalizeConfig(&def)
		_ = saveConfigAtomic(path, &def)
		currConfig = &def
		return cloneConfig(currConfig), nil
	}

	data, err := os.ReadFile(path)
	if err != nil {
		logger.Errorf("[AutoMotion] LoadConfig: os.ReadFile failed: %v", err)
		return nil, fmt.Errorf("failed to read automotion config: %w", err)
	}

	var cfg Config
	if err := json.Unmarshal(data, &cfg); err != nil {
		logger.Errorf("[AutoMotion] LoadConfig: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse automotion config: %w", err)
	}

	normalizeConfig(&cfg)
	currConfig = &cfg
	return cloneConfig(currConfig), nil
}

// SaveConfig persists updated config strictly to SQLite automation_targets & automation_extensions tables
// when SQLite is initialized (and only falls back to automotion.json when running without SQLite).
func SaveConfig(cfg *Config) error {
	cfgLock.Lock()
	defer cfgLock.Unlock()

	if cfg == nil {
		return ErrNilConfig
	}

	normalizeConfig(cfg)

	if persistence.GetSharedDB() != nil {
		raw, err := json.MarshalIndent(cfg, "", "  ")
		if err != nil {
			logger.Errorf("[AutoMotion] SaveConfig: json.MarshalIndent failed: %v", err)
			return fmt.Errorf("failed to marshal automotion config: %w", err)
		}
		if err := persistence.SaveAutoMotionConfig(string(raw)); err != nil {
			logger.Errorf("[AutoMotion] SaveConfig: persistence.SaveAutoMotionConfig failed: %v", err)
			return fmt.Errorf("failed to save automotion config to SQLite: %w", err)
		}
		currConfig = cloneConfig(cfg)
		return nil
	}

	if err := saveConfigAtomic(configPath, cfg); err != nil {
		logger.Errorf("[AutoMotion] SaveConfig: saveConfigAtomic failed: %v", err)
		return err
	}

	currConfig = cloneConfig(cfg)
	return nil
}

func saveConfigAtomic(path string, cfg *Config) error {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0755); err != nil {
		logger.Errorf("[AutoMotion] saveConfigAtomic: os.MkdirAll failed: %v", err)
		return fmt.Errorf("failed to create directory for %s: %w", path, err)
	}

	data, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		logger.Errorf("[AutoMotion] saveConfigAtomic: json.MarshalIndent failed: %v", err)
		return fmt.Errorf("failed to serialize automotion config: %w", err)
	}

	tmpFile, err := os.CreateTemp(dir, "automotion_*.tmp")
	if err != nil {
		logger.Errorf("[AutoMotion] saveConfigAtomic: os.CreateTemp failed: %v", err)
		return fmt.Errorf("failed to create temp file: %w", err)
	}
	tmpName := tmpFile.Name()

	if _, err := tmpFile.Write(data); err != nil {
		logger.Errorf("[AutoMotion] saveConfigAtomic: tmpFile.Write failed: %v", err)
		tmpFile.Close()
		os.Remove(tmpName)
		return fmt.Errorf("failed to write config temp file: %w", err)
	}
	if err := tmpFile.Close(); err != nil {
		logger.Errorf("[AutoMotion] saveConfigAtomic: tmpFile.Close failed: %v", err)
		os.Remove(tmpName)
		return fmt.Errorf("failed to close temp file: %w", err)
	}

	if err := os.Rename(tmpName, path); err != nil {
		logger.Errorf("[AutoMotion] saveConfigAtomic: os.Rename failed: %v", err)
		os.Remove(path)
		if err2 := os.Rename(tmpName, path); err2 != nil {
			logger.Errorf("[AutoMotion] saveConfigAtomic: os.Rename failed: %v", err2)
			os.Remove(tmpName)
			return fmt.Errorf("failed to rename temp config file: %w", err2)
		}
	}
	return nil
}

// MatchesExtension checks if a given file path matches any configured extension.
func MatchesExtension(filePath string, allowedExts []string) bool {
	ext := strings.ToLower(strings.TrimSpace(strings.TrimPrefix(filepath.Ext(filePath), ".")))
	if ext == "" {
		return false
	}
	for _, a := range allowedExts {
		cleanAllowed := strings.ToLower(strings.TrimSpace(strings.TrimPrefix(a, ".")))
		if cleanAllowed != "" && cleanAllowed == ext {
			return true
		}
	}
	return false
}
