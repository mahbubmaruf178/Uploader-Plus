package assets

import (
	"embed"
	"io/fs"
)

// distFS embeds the compiled Vite + SolidJS + Tailwind CSS v4 production bundle
// from assets/dist/ so standalone executables run from any directory with zero external files.
//
//go:embed all:dist
var distFS embed.FS

// FS exposes the embedded SPA root (index.html, favicon.svg, assets/*).
var FS fs.FS = mustSub(distFS, "dist")

func mustSub(f fs.FS, dir string) fs.FS {
	sub, err := fs.Sub(f, dir)
	if err != nil {
		panic(err)
	}
	return sub
}
