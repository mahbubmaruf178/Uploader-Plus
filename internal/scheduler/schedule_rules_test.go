package scheduler

import (
	"context"
	"testing"
	"time"
)

func TestMatchRuleAt_DaytimeAndOvernight(t *testing.T) {
	cfg := ScheduleConfig{
		Enabled: true,
		Rules: []ScheduleRule{
			{
				ID:                "night",
				Name:              "Night Unlimited",
				Enabled:           true,
				Days:              []int{int(time.Monday), int(time.Tuesday)},
				StartTime:         "23:00",
				EndTime:           "07:00",
				Action:            ActionUnlimited,
				DownloadLimitKBps: 0,
			},
			{
				ID:                "work",
				Name:              "Workday Throttle",
				Enabled:           true,
				Days:              nil, // every day
				StartTime:         "09:00",
				EndTime:           "18:00",
				Action:            ActionThrottle,
				DownloadLimitKBps: 2048,
				UploadLimitKBps:   512,
			},
		},
	}

	// Monday 23:30 -> matches overnight rule started Monday
	monNight := time.Date(2026, 12, 7, 23, 30, 0, 0, time.Local) // Dec 7 2026 is Monday
	if r := MatchRuleAt(cfg, monNight); r == nil || r.ID != "night" {
		t.Fatalf("expected night rule on Mon 23:30, got %+v", r)
	}

	// Tuesday 02:15 -> matches overnight tail started Monday
	tueEarly := time.Date(2026, 12, 8, 2, 15, 0, 0, time.Local)
	if r := MatchRuleAt(cfg, tueEarly); r == nil || r.ID != "night" {
		t.Fatalf("expected night rule on Tue 02:15, got %+v", r)
	}

	// Thursday 02:15 -> yesterday was Wednesday (not in Days), should not match night
	thuEarly := time.Date(2026, 12, 10, 2, 15, 0, 0, time.Local)
	if r := MatchRuleAt(cfg, thuEarly); r != nil {
		t.Fatalf("expected nil on Thu 02:15, got %+v", r)
	}

	// Thursday 12:00 -> matches workday throttle
	thuNoon := time.Date(2026, 12, 10, 12, 0, 0, 0, time.Local)
	if r := MatchRuleAt(cfg, thuNoon); r == nil || r.ID != "work" {
		t.Fatalf("expected work rule on Thu 12:00, got %+v", r)
	}
}

func TestWindowScheduler_TransitionsPauseToDefault(t *testing.T) {
	var appliedDL, appliedUL int64
	var appliedMax, pauseCalls, resumeCalls int

	ws := NewWindowScheduler(WindowCallbacks{
		GetDefaults: func() (int64, int64, int) {
			return 10 * 1024 * 1024, 5 * 1024 * 1024, 5
		},
		ApplyLimits: func(dl, ul int64, maxActive int) {
			appliedDL, appliedUL, appliedMax = dl, ul, maxActive
		},
		PauseAll: func(ctx context.Context) int {
			pauseCalls++
			return 2
		},
		ResumeAll: func(ctx context.Context) int {
			resumeCalls++
			return 2
		},
	})

	ws.UpdateConfig(context.Background(), ScheduleConfig{
		Enabled: true,
		Rules: []ScheduleRule{
			{
				ID:        "pause_morning",
				Name:      "Morning Pause",
				Enabled:   true,
				StartTime: "08:00",
				EndTime:   "10:00",
				Action:    ActionPause,
			},
			{
				ID:                 "throttle_day",
				Name:               "Day Throttle",
				Enabled:            true,
				StartTime:          "10:00",
				EndTime:            "18:00",
				Action:             ActionThrottle,
				DownloadLimitKBps:  1024,
				UploadLimitKBps:    256,
				MaxActiveDownloads: 2,
			},
		},
	})

	// Evaluate inside pause window (09:00)
	st := ws.EvaluateAt(context.Background(), time.Date(2026, 12, 8, 9, 0, 0, 0, time.Local))
	if !st.PausedBySchedule || st.ActiveRuleID != "pause_morning" || pauseCalls == 0 {
		t.Fatalf("expected pause window active, got status=%+v pauseCalls=%d", st, pauseCalls)
	}

	// Evaluate inside throttle window (11:00) -> should auto-resume and apply throttled limits
	st = ws.EvaluateAt(context.Background(), time.Date(2026, 12, 8, 11, 0, 0, 0, time.Local))
	if st.PausedBySchedule || st.ActiveRuleID != "throttle_day" || resumeCalls == 0 {
		t.Fatalf("expected transition to throttle+resume, got status=%+v resumeCalls=%d", st, resumeCalls)
	}
	if appliedDL != 1024*1024 || appliedUL != 256*1024 || appliedMax != 2 {
		t.Fatalf("unexpected limits applied: dl=%d ul=%d max=%d", appliedDL, appliedUL, appliedMax)
	}

	// Evaluate outside any window (20:00) -> restores defaults
	st = ws.EvaluateAt(context.Background(), time.Date(2026, 12, 8, 20, 0, 0, 0, time.Local))
	if st.AppliedAction != ActionDefault || appliedDL != 10*1024*1024 || appliedMax != 5 {
		t.Fatalf("expected defaults restored, got status=%+v dl=%d max=%d", st, appliedDL, appliedMax)
	}
}
