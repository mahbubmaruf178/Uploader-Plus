# Uploader Plus v1.0.0-beta

> **First Public Beta Release** — Single-binary multi-protocol downloader, BitTorrent client, cross-cloud file manager, rclone-style folder sync & task runner, and automated multi-host uploader.

---

## Highlights & Features

- **Multi-Segment HTTP / HLS Downloader**: Up to 32x dynamic work-stealing segments, pause/resume, per-task speed limits, URL refresh, and direct **Cloud → Local** multi-segment downloads.
- **Built-In BitTorrent Engine**: Magnet links and `.torrent` files with selective file download, tracker/peer telemetry, and seeding controls.
- **20 Cloud & Video Host Drivers**: Google Drive, OneDrive, Dropbox, MEGA, pCloud, PikPak, Proton Drive, TeraBox, Cloudflare R2, Amazon S3 / S3-compatible, Storj, Cloudinary, FTP/FTPS, Akamai NetStorage, Doodstream, Streamtape, Mixdrop, LuluStream, and VOE.
- **Cross-Cloud Copy & Direct URL → Cloud Streaming**: Zero-disk `io.Pipe` streaming bridge for URL mirroring and server-side/streaming cross-cloud transfers, with automatic disk-buffered fallback where needed.
- **rclone-Style Folder Sync & Cloud Task Runner (`/tasks`)**:
  - One-time **Copy / Sync (Mirror) / Move** with dry-run previews, size/mtime comparison policies, glob include/exclude filters, concurrent transfers/checkers, and safety guards (`max_delete`, `delete-after`).
  - **Folder Watcher Tasks** to automatically detect and sync newly added cloud files on a schedule, with live progress visible across `/tasks`, `/download`, and `/uploder`.
- **AutoMotion Upload Pipeline**: Event-driven automatic uploading of completed downloads to multiple targets with **account rotation & failover**.
- **Bandwidth & Queue Scheduler**: Time-window speed limits and pause/resume schedules.
- **Cloud Quota & Link Health Checker**: Real-time storage usage/quota display in Host Manager and link liveness verification.
- **Native Desktop App + Headless Web Server**:
  - **Wails v3** native desktop app with System Tray, Dark/Light themes, PC boot autostart, and built-in GitHub Releases manual updater.
  - **Cobra CLI** (`server`, `public`, `private`, `set-port`, `version`) for LAN/VPS headless deployment with zero external runtime dependencies.

---

## Release Binaries

| Platform | Architecture | Binary | Mode |
| --- | --- | --- | --- |
| **Windows** | x64 (`amd64`) | `uploaderplus-windows-amd64.exe` | Native Wails v3 Desktop + Web Console |
| **Windows** | ARM64 (`arm64`) | `uploaderplus-windows-arm64.exe` | Native Wails v3 Desktop + Web Console |
| **Windows** | x86 32-bit (`386`) | `uploaderplus-windows-386.exe` | Native Wails v3 Desktop + Web Console |
| **Linux** | x64 (`amd64`) | `uploaderplus-linux-amd64` | Native GTK4/WebKitGTK 6.0 Desktop + Auto Server Fallback |
| **Linux** | x64 (`amd64`) | `uploaderplus-linux-amd64-headless` | Pure-Go Headless Server / VPS (Zero CGO) |
| **Linux** | ARM64 (`arm64`) | `uploaderplus-linux-arm64-headless` | Pure-Go Headless Server / VPS (Zero CGO) |
| **Linux** | x86 32-bit (`386`) | `uploaderplus-linux-386-headless` | Pure-Go Headless Server / VPS (Zero CGO) |
| **Checksums** | All | `checksums.txt` | SHA-256 verification hashes |

---

## Quick Start

### Windows Desktop
Download `uploaderplus-windows-amd64.exe` (or `arm64`/`386`) and double-click to launch the native desktop app, or run in headless/LAN server mode:
```powershell
.\uploaderplus-windows-amd64.exe server
.\uploaderplus-windows-amd64.exe public
```

### Linux Server / VPS (Headless)
```bash
chmod +x uploaderplus-linux-amd64-headless
./uploaderplus-linux-amd64-headless server
```

### Verify SHA-256 Checksum
```bash
# Linux / macOS
sha256sum -c checksums.txt --ignore-missing

# Windows PowerShell
Get-FileHash .\uploaderplus-windows-amd64.exe -Algorithm SHA256
```

---

## Beta Notes
- This is the initial **`v1.0.0-beta`** release. Please report any bugs, driver quirks, or feature requests via [GitHub Issues](https://github.com/mahbubmaruf178/uploader-plus/issues).
- Built with Go 1.27, Wails v3, SolidJS, TypeScript, Tailwind CSS v4, and `coder/websocket`.
