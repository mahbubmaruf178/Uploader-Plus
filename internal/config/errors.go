package config

import "errors"

var (
	ErrNilSettings   = errors.New("cannot save nil settings")
	ErrNilHostConfig = errors.New("cannot save nil host config")
)
