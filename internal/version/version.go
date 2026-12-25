package version

// Current is the application semantic version (can be overridden via -ldflags "-X uploaderplus/internal/version.Current=2.0.0").
var Current = "2.0.0"

// DefaultUpdateRepo is the GitHub "owner/repo" slug checked for new releases.
var DefaultUpdateRepo = "mahbubmaruf178/uploader-plus"
