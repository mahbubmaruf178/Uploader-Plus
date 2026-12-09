package automotion

import "errors"

var (
	ErrTaskNotFound     = errors.New("task not found")
	ErrFilePathRequired = errors.New("file_path is required")
	ErrFileNotFound     = errors.New("file not found")
	ErrNilConfig        = errors.New("cannot save nil config")
	ErrNoMatchingFiles  = errors.New("no matching files found in directory")
	ErrUnsupportedHost  = errors.New("unsupported host")
)
