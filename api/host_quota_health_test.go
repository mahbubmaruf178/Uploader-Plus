package api

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCheckLinkHealth_AliveDeadUnknown(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/ok":
			w.Header().Set("Content-Type", "video/mp4")
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte("MP4BYTES"))
		case "/missing":
			w.WriteHeader(http.StatusNotFound)
		case "/soft404":
			w.Header().Set("Content-Type", "text/html")
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte("<html><body>Sorry, this video was deleted by owner.</body></html>"))
		case "/ratelimit":
			w.WriteHeader(http.StatusTooManyRequests)
		}
	}))
	defer srv.Close()

	alive := CheckLinkHealth(context.Background(), "t1", srv.URL+"/ok")
	if alive.Status != "alive" {
		t.Fatalf("expected alive, got %+v", alive)
	}

	dead404 := CheckLinkHealth(context.Background(), "t2", srv.URL+"/missing")
	if dead404.Status != "dead" {
		t.Fatalf("expected dead for 404, got %+v", dead404)
	}

	softDead := CheckLinkHealth(context.Background(), "t3", srv.URL+"/soft404")
	if softDead.Status != "dead" {
		t.Fatalf("expected dead for soft-404 page, got %+v", softDead)
	}

	unknown := CheckLinkHealth(context.Background(), "t4", srv.URL+"/ratelimit")
	if unknown.Status != "unknown" {
		t.Fatalf("expected unknown for 429, got %+v", unknown)
	}
}
