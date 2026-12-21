package telegram

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"mime"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"uploaderplus/pkg/logger"
)

const (
	telegramMaxThumbBytes = 200 * 1024
	videoProbeTimeout     = 10 * time.Second
	videoThumbTimeout     = 15 * time.Second
	maxProbeJSONBytes     = 64 * 1024
)

type videoMetadata struct {
	Duration   float64
	Width      int
	Height     int
	ThumbBytes []byte
}

var videoMimeByExt = map[string]string{
	".mp4":  "video/mp4",
	".m4v":  "video/mp4",
	".mov":  "video/quicktime",
	".mkv":  "video/x-matroska",
	".webm": "video/webm",
	".avi":  "video/x-msvideo",
	".flv":  "video/x-flv",
	".ts":   "video/mp2t",
	".wmv":  "video/x-ms-wmv",
	".3gp":  "video/3gpp",
	".mpeg": "video/mpeg",
	".mpg":  "video/mpeg",
}

func isVideoFile(fileName string) bool {
	ext := strings.ToLower(filepath.Ext(strings.TrimSpace(fileName)))
	_, ok := videoMimeByExt[ext]
	return ok
}

func videoMimeType(fileName string) string {
	ext := strings.ToLower(filepath.Ext(strings.TrimSpace(fileName)))
	if m, ok := videoMimeByExt[ext]; ok {
		return m
	}
	if m := mime.TypeByExtension(ext); m != "" {
		return m
	}
	return "video/mp4"
}

type ffprobeSideData struct {
	Rotation json.RawMessage `json:"rotation"`
}

type ffprobeStream struct {
	Width        int               `json:"width"`
	Height       int               `json:"height"`
	Duration     string            `json:"duration"`
	Tags         map[string]string `json:"tags"`
	SideDataList []ffprobeSideData `json:"side_data_list"`
}

type ffprobeOutput struct {
	Streams []ffprobeStream `json:"streams"`
	Format  struct {
		Duration string `json:"duration"`
	} `json:"format"`
}

func isRightAngleRotation(rot int) bool {
	abs := rot % 360
	if abs < 0 {
		abs += 360
	}
	return abs == 90 || abs == 270
}

func parseRotationValue(raw json.RawMessage) (int, bool) {
	s := strings.Trim(strings.TrimSpace(string(raw)), `"`)
	if s == "" {
		return 0, false
	}
	if f, err := strconv.ParseFloat(s, 64); err == nil {
		return int(f), true
	}
	return 0, false
}

func hasSwapRotation(s ffprobeStream) bool {
	if rawRot, ok := s.Tags["rotate"]; ok {
		if f, err := strconv.ParseFloat(strings.TrimSpace(rawRot), 64); err == nil {
			if isRightAngleRotation(int(f)) {
				return true
			}
		}
	}
	for _, sd := range s.SideDataList {
		if rot, ok := parseRotationValue(sd.Rotation); ok && isRightAngleRotation(rot) {
			return true
		}
	}
	return false
}

func parseFFprobeJSON(raw []byte) (duration float64, width, height int) {
	var parsed ffprobeOutput
	if err := json.Unmarshal(raw, &parsed); err != nil || len(parsed.Streams) == 0 {
		return 0, 0, 0
	}
	st := parsed.Streams[0]
	width, height = st.Width, st.Height
	if hasSwapRotation(st) {
		width, height = height, width
	}
	durStr := strings.TrimSpace(st.Duration)
	if durStr == "" {
		durStr = strings.TrimSpace(parsed.Format.Duration)
	}
	if f, err := strconv.ParseFloat(durStr, 64); err == nil && f > 0 {
		duration = f
	}
	return duration, width, height
}

func probeVideoWithFFprobe(ctx context.Context, filePath string) (float64, int, int) {
	bin, err := exec.LookPath("ffprobe")
	if err != nil {
		return 0, 0, 0
	}
	probeCtx, cancel := context.WithTimeout(ctx, videoProbeTimeout)
	defer cancel()
	cmd := exec.CommandContext(
		probeCtx, bin, "-v", "error", "-select_streams", "v:0",
		"-show_entries", "stream=width,height,duration:stream_tags=rotate:stream_side_data=rotation:format=duration",
		"-of", "json", filePath,
	)
	hideCmdWindow(cmd)
	out, err := captureCommandOutput(cmd, maxProbeJSONBytes)
	if err != nil || len(out) == 0 {
		return 0, 0, 0
	}
	return parseFFprobeJSON(out)
}

func captureCommandOutput(cmd *exec.Cmd, limit int64) ([]byte, error) {
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	if err := cmd.Start(); err != nil {
		return nil, err
	}
	data, readErr := io.ReadAll(io.LimitReader(stdout, limit))
	waitErr := cmd.Wait()
	if readErr != nil {
		return nil, readErr
	}
	if waitErr != nil {
		return nil, waitErr
	}
	return data, nil
}

func isValidJPEG(data []byte) bool {
	return len(data) >= 4 && data[0] == 0xFF && data[1] == 0xD8
}

func thumbSeekSeconds(duration float64) float64 {
	if duration <= 3.0 {
		return 0
	}
	seek := duration * 0.1
	if seek > 5.0 {
		return 5.0
	}
	return seek
}

func buildFFmpegThumbArgs(filePath string, seekSec float64, maxDim, quality int) []string {
	args := []string{"-y", "-hide_banner", "-loglevel", "error"}
	if seekSec > 0 {
		args = append(args, "-ss", fmt.Sprintf("%.2f", seekSec))
	}
	vf := fmt.Sprintf("scale='min(%d,iw)':'min(%d,ih)':force_original_aspect_ratio=decrease", maxDim, maxDim)
	return append(args,
		"-i", filePath, "-frames:v", "1", "-vf", vf,
		"-f", "image2pipe", "-vcodec", "mjpeg", "-q:v", strconv.Itoa(quality), "pipe:1",
	)
}

func runFFmpegThumb(ctx context.Context, bin, filePath string, seekSec float64, maxDim, quality int) []byte {
	thumbCtx, cancel := context.WithTimeout(ctx, videoThumbTimeout)
	defer cancel()
	cmd := exec.CommandContext(thumbCtx, bin, buildFFmpegThumbArgs(filePath, seekSec, maxDim, quality)...)
	hideCmdWindow(cmd)
	var errBuf bytes.Buffer
	cmd.Stderr = &limitedWriter{w: &errBuf, remain: 512}
	data, err := captureCommandOutput(cmd, telegramMaxThumbBytes+1)
	if err != nil {
		logger.Debugf("[Telegram] ffmpeg thumbnail extract failed: %v (%s)", err, strings.TrimSpace(errBuf.String()))
		return nil
	}
	if !isValidJPEG(data) {
		return nil
	}
	return data
}

type limitedWriter struct {
	w      io.Writer
	remain int
}

func (l *limitedWriter) Write(p []byte) (int, error) {
	if l.remain <= 0 {
		return len(p), nil
	}
	n := len(p)
	if n > l.remain {
		_, _ = l.w.Write(p[:l.remain])
		l.remain = 0
		return n, nil
	}
	l.remain -= n
	_, err := l.w.Write(p)
	return n, err
}

func extractVideoThumbWithFFmpeg(ctx context.Context, filePath string, duration float64) []byte {
	bin, err := exec.LookPath("ffmpeg")
	if err != nil {
		return nil
	}
	seekSec := thumbSeekSeconds(duration)
	data := runFFmpegThumb(ctx, bin, filePath, seekSec, 320, 5)
	if data == nil && seekSec > 0 {
		seekSec = 0
		data = runFFmpegThumb(ctx, bin, filePath, 0, 320, 5)
	}
	if len(data) > telegramMaxThumbBytes {
		data = runFFmpegThumb(ctx, bin, filePath, seekSec, 240, 12)
	}
	if len(data) > telegramMaxThumbBytes {
		return nil
	}
	return data
}

func extractVideoMetadata(ctx context.Context, filePath string) *videoMetadata {
	if strings.TrimSpace(filePath) == "" || !isVideoFile(filePath) {
		return nil
	}
	dur, w, h := probeVideoWithFFprobe(ctx, filePath)
	thumb := extractVideoThumbWithFFmpeg(ctx, filePath, dur)
	return &videoMetadata{
		Duration:   dur,
		Width:      w,
		Height:     h,
		ThumbBytes: thumb,
	}
}
