package engine

import (
	"path/filepath"
	"strings"
)

var extToCategoryMap = map[string]string{
	".mp4": "Video", ".mkv": "Video", ".avi": "Video", ".mov": "Video",
	".wmv": "Video", ".flv": "Video", ".webm": "Video", ".m4v": "Video",
	".ts": "Video", ".mp5": "Video", ".mpeg": "Video", ".mpg": "Video",

	".zip": "Compressed", ".rar": "Compressed", ".7z": "Compressed", ".tar": "Compressed",
	".gz": "Compressed", ".bz2": "Compressed", ".xz": "Compressed", ".iso": "Compressed", ".tgz": "Compressed",

	".mp3": "Music", ".flac": "Music", ".wav": "Music", ".aac": "Music",
	".ogg": "Music", ".m4a": "Music", ".opus": "Music", ".wma": "Music",

	".exe": "Programs", ".msi": "Programs", ".dmg": "Programs", ".pkg": "Programs",
	".deb": "Programs", ".rpm": "Programs", ".apk": "Programs", ".appimage": "Programs",
	".bat": "Programs", ".sh": "Programs",

	".pdf": "Documents", ".doc": "Documents", ".docx": "Documents", ".xls": "Documents",
	".xlsx": "Documents", ".ppt": "Documents", ".pptx": "Documents", ".txt": "Documents",
	".epub": "Documents", ".csv": "Documents", ".md": "Documents",
}

// AutoClassifyCategory classifies a filename into smart download categories:
// Video, Compressed, Music, Programs, Documents, or General.
func AutoClassifyCategory(name string) string {
	lower := strings.ToLower(strings.TrimSpace(name))
	ext := strings.ToLower(filepath.Ext(lower))
	if cat, ok := extToCategoryMap[ext]; ok {
		return cat
	}
	if strings.Contains(lower, "1080p") || strings.Contains(lower, "720p") || strings.Contains(lower, "480p") || strings.Contains(lower, "2160p") || strings.Contains(lower, "x264") || strings.Contains(lower, "x265") {
		return "Video"
	}
	return "General"
}
