package version

// Current is the application semantic version (can be overridden via -ldflags "-X uploaderplus/internal/version.Current=1.0.0-beta").
var Current = "1.0.0-beta"

// DefaultUpdateRepo is the GitHub "owner/repo" slug checked for new releases.
var DefaultUpdateRepo = "mahbubmaruf178/uploader-plus"
