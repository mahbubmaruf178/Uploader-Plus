# Uploader Plus

<div align="center">

![Go Version](https://img.shields.io/badge/Go-1.27-00ADD8?style=flat&logo=go)
![Desktop](https://img.shields.io/badge/Desktop-Wails%20v3%20Native-7C3AED)
![CLI](https://img.shields.io/badge/CLI-Cobra%20v1.10-22C55E)
![WebSockets](https://img.shields.io/badge/Realtime-SockR%20WebSockets-orange)
![Database](https://img.shields.io/badge/Database-SQLite%20(Pure%20Go)-blue)
![Frontend](https://img.shields.io/badge/Frontend-SolidJS%20%2B%20TypeScript-2C4F7C)
![Arch](https://img.shields.io/badge/Arch-x64%20%7C%20ARM64%20%7C%20x86-darkgreen)

**High-Performance Multi-Protocol Download Engine, Cloud & Video Host Automation Pipeline, Native Desktop App, and Media Control Plane — in One Standalone Binary.**

[Features](#-key-features) • [Desktop & CLI](#-desktop-app--cobra-cli) • [Auto-Update & Autostart](#-auto-update--pc-boot-autorun) • [Supported Hosts](#-supported-cloud--video-hosts) • [Adding/Deleting Drivers](#-adding--deleting-a-host-driver) • [Architecture](#-architecture) • [Project Structure](#-project-structure--tree) • [Configuration](#-configuration) • [Getting Started](#-getting-started)

</div>

---

## 📖 Overview

**Uploader Plus** is an all-in-one download engine, cloud automation pipeline, and native desktop/server control plane written in Go. It unifies high-concurrency multi-segment HTTP/HLS downloading and BitTorrent with an event-driven post-processing pipeline (**AutoMotion**) that routes completed files automatically to **20 cloud storage providers and video streaming platforms**.

Compiled as a **single self-contained executable** with embedded SPA assets, embedded Windows `.exe` logo icon, Wails v3 native WebView + System Tray (with automatic headless server fallback on Linux), Cobra CLI, PC boot autorun, GitHub Releases auto-update, and full-stack panic recovery.

---

## ⚡ Key Features

### 🚀 1. Advanced Download Engine
- **HTTP/HTTPS Multi-Connection Segmented Downloader**:
  - Up to 32 parallel segments with dynamic work-stealing and thread-safe atomic `.part` writing (`internal/storage/file_writer.go`).
  - HTTP Range resumption, expired URL refresh without restarting, and connection reuse.
  - Direct stream extractors and **HLS/m3u8** playlist recording with AES-128 decryption (`internal/engine/http/`).
- **BitTorrent Engine**:
  - Built on `anacrolix/torrent` supporting Magnet URIs and `.torrent` uploads.
  - DHT, PEX, UPnP port mapping, uTP transport, and granular per-file priority / skip control.
  - **Instant Single-File Upload Hook**: Triggers cloud upload immediately when an individual file inside a multi-file torrent finishes downloading.
  - Crash recovery with persistent session state restoration.

### 🔄 2. AutoMotion Pipeline
- Rule-based, event-driven automation engine (`internal/automotion`) persisted in SQLite.
- Host selectors dynamically filter to accounts configured in **Host Manager** (showing a clear `None` state when no accounts exist).
- Routes matching files by extension (`.mp4`, `.mkv`, `.zip`, etc.) across multiple cloud & video accounts simultaneously.
- Multi-target cleanup safety: only deletes local files when `DeleteAfterUpload` is enabled **and** every sibling target succeeds.
- Subscribes to `EventTaskCompleted` and `EventFileCompleted`.

### ☁️ 3. Cloud & Video Host Integration (20 Platforms)
- Unified pure-Go driver architecture (`pkg/driver`) centered around a single registry (`internal/host_regiester/registry.go`) that powers dynamic WebSocket routes and the SolidJS UI (`host/providers` RPC).
- Standardized remote directory pagination (`{ "pagination": { "next_token", "has_more", "total" }, "list": [...] }`) across all 20 drivers, with true upstream cursor pagination for **OneDrive** (`@odata.nextLink`), **Google Drive** (`nextPageToken`), **Cloudflare R2 / Amazon S3 / Storj** (`NextContinuationToken`), **Dropbox** (`cursor`), **PikPak / PikPak Share** (`next_page_token`), and **Proton Drive** (`Page`).
- Native OAuth 2.0 flows with CSRF `state` protection (Google Drive, Microsoft OneDrive, Dropbox, pCloud).
- Zero-copy streaming uploads (`io.MultiReader`) and validated cross-host cloud-to-cloud copy/paste — rejects HTML/JSON/XML error pages and web viewer URLs instead of uploading bogus files, and clearly reports hosts that do not allow direct binary download.
- **Remote Cloud & Video Host Manager**: Browse remote directories with **Load More** upstream cursor pagination, client-side page size (`10`–`200`) and sorting (name, size, date, views), rename/delete files, create folders, and copy direct/embed links.

### 🖥️ 4. Native Wails v3 Desktop App & System Tray
- **Single-File Standalone Binary**: The compiled SolidJS + TypeScript + Tailwind CSS v4 Web Console (`assets/dist/`) is embedded inside the binary via `assets/embed.go` (live disk `./assets/dist` override remains active in dev mode), built with `-trimpath` and relative log paths so deployed executables never expose local developer paths.
- **Clean Windows Experience**: Linked with `-H=windowsgui` and a multi-resolution embedded logo icon + Windows `RT_MANIFEST` (`16×16` to `256×256` via `scripts/genicon`) — double-clicking `uploaderplus.exe` launches the native window directly with **zero terminal popup**, while CLI subcommands automatically attach to your parent terminal.
- **Persistent Login & WebView2 Profile**: Desktop WebView2 pins its profile to `./data/webview2` and auth sessions persist in SQLite (`auth_sessions`), so you stay signed in across app restarts.
- **System Tray & Window Lifecycle**:
  - Close (`X`) prompt asks whether to **Minimize to Tray**, **Exit App**, or **Cancel**.
  - Tray controls: Show/Hide, Open in Browser, Open Downloads Folder, Pause/Resume All, **Start on PC Boot (Minimized)**, Always on Top, **Check for Updates...**, About, and Quit.
  - Single Instance lock focuses the running window if launched a second time.
  - Clean UI with no top menu toolbar (`F12` toggles WebView DevTools).
- **Linux Auto-Fallback**: Automatically detects `DISPLAY` / `WAYLAND_DISPLAY` and WebKitGTK; if unavailable (e.g. VPS/SSH), seamlessly runs in HTTP/WebSocket server mode. Pure-Go `-tags headless` binaries are also built for zero-CGO servers.

### 🔁 5. On-Demand Updates & PC Boot Autorun
- **GitHub Releases Updater (`internal/updater`)**:
  - **Manual, user-initiated update checks** (no automatic background checks on startup): click **Check for Updates** in **Settings → System & Startup** (or **System Tray → Check for Updates...**), or run `uploaderplus update`.
  - Live update status & download progress bar inside **Settings → System & Startup** and the Web Console sidebar once an update is discovered.
  - Semantic version comparison, automatic OS/arch/headless asset matching, SHA-256 verification (`checksums.txt` / `.sha256`), safe Windows `.old` rename-swap with rollback + startup cleanup, and `uploaderplus update` CLI.
- **Cross-Platform PC Boot Autorun (`internal/autostart`)**:
  - **Windows**: `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\UploaderPlus` (no admin/UAC required; visible in Task Manager → Startup apps).
  - **Linux**: `systemd --user` service (`~/.config/systemd/user/uploaderplus.service`) for headless/server mode, or XDG Autostart (`~/.config/autostart/uploaderplus.desktop`) for desktop environments.
  - **macOS**: Per-user LaunchAgent (`~/Library/LaunchAgents/com.uploaderplus.app.plist`).
  - Controllable from the **System Tray**, **Web Console → Settings → System & Startup**, and `uploaderplus autostart` CLI.

### 🛡️ 6. Full-Stack Crash Recovery, UI Diagnostics & Hardened Security
- **Backend Panic Recovery (`internal/crashguard`)**: Captures panics across `main`, Wails desktop (`PanicHandler`), HTTP middleware, EventBus subscribers, AutoMotion workers, and HTTP/BitTorrent download engines — writing timestamped stack-trace reports to `data/crashes/` (capped at 20 files).
- **Frontend `<ErrorBoundary>` & Diagnostics**: Catches UI rendering crashes and unhandled promise rejections, persists structured reports to SQLite (`client_errors` via `/api/client-errors`), and exposes them in **Settings → Diagnostics** without blanking the whole app.
- **Security**: Bcrypt Web Console authentication in SQLite (`data/downloads.db`), persistent SHA-256 hashed sessions (`auth_sessions`) with instant session/WebSocket revocation on logout or password change, symlink-safe path jailing (`filemanager.ValidateSafePath`), sandboxed HTTP 206 Range media previews (`/api/files/stream`), and loopback-only `/debug/pprof/`.

### 📊 7. Real-Time Telemetry, SockR RPC & Adaptive Theme UI
- Custom bi-directional JSON-RPC WebSocket protocol (`pkg/sockr`) with `req_id` correlation and topic pub/sub.
- Real-time CPU, RAM, Disk, and bandwidth telemetry across Windows, Linux, and macOS (`internal/sysinfo`) with token-bucket rate limiters.
- Compiled **SolidJS + TypeScript + Vite 6 + Tailwind CSS v4** SPA featuring a **Dark / White theme toggle** in the sidebar, dynamic host/port WebSocket resolution (`config.toml`), and custom themed in-app modal dialogs (`DialogHost`) replacing all native browser `alert`/`confirm`/`prompt` popups.

---

## 💻 Desktop App & Cobra CLI

Running `uploaderplus` with no arguments launches the native Wails v3 desktop app (or automatically falls back to server mode on headless Linux), automatically binding to `ServerHost` and `ServerPort` from `config.toml` unless overridden by CLI flags. All system operations are also exposed via Cobra CLI:

| Command | Description |
| :--- | :--- |
| `uploaderplus` / `uploaderplus desktop [--minimized] [--host H] [-p PORT]` | Launch the native Wails v3 desktop app with System Tray (defaults to `config.toml` `ServerHost`/`ServerPort`; auto-falls back to server if no display/WebView). |
| `uploaderplus serve [--host H] [-p PORT] [--all] [--open]` | Run strictly in headless HTTP/WebSocket server mode. |
| `uploaderplus public [-p PORT] [--run] [--server]` | Set `ServerHost = "0.0.0.0"` in `config.toml` so Uploader Plus is accessible over your LAN/public IP, and print reachable `http://<ip>:<port>` URLs. Subcommands: `enable\|on`, `disable\|off`, `status` (aliases: `expose`, `lan`). |
| `uploaderplus private` | Restrict `ServerHost` back to `127.0.0.1` (localhost only) in `config.toml` (alias: `local`). |
| `uploaderplus daemon start \| stop \| restart \| status \| logs` | Manage Uploader Plus as a detached background server process (`data/uploaderplus.pid`, `data/daemon.log`). |
| `uploaderplus autostart enable \| disable \| status` | Configure automatic launch on PC boot/login (`--mode desktop\|server`, `--minimized`, `--all`, `-p`). |
| `uploaderplus update [--check] [--restart] [--repo owner/repo]` | Check GitHub Releases, verify SHA-256, and update the binary in place. |
| `uploaderplus open [-p PORT]` | Open the running Web Console in the default browser. |
| `uploaderplus status` | Print live daemon PID, uptime, and HTTP health status. |
| `uploaderplus config [show \| path \| set-port <port> \| set-download-dir <dir>]` | Inspect or update `config.toml` settings (`ServerPort`, `DownloadPath`, etc.). |
| `uploaderplus version` | Display app version, build mode, WebView support, platform, and Go version. |

### Exposing Uploader Plus Over Your IP Address (LAN / Remote)
```powershell
# Persist ServerHost = "0.0.0.0" in config.toml and print LAN IP URLs
.\uploaderplus.exe public

# Enable public IP access on a custom default port (e.g. 9090) and start immediately
.\uploaderplus.exe public -p 9090 --run

# Change default port in config.toml without changing host
.\uploaderplus.exe config set-port 9090

# Inspect current access mode & reachable IP URLs
.\uploaderplus.exe public status

# Restrict back to localhost only (127.0.0.1)
.\uploaderplus.exe private
```

---

## 🔄 Auto-Update & PC Boot Autorun

### Enabling Autorun on PC Start/Boot
- **From Desktop Tray**: Right-click tray icon → **Start on PC Boot (Minimized)**.
- **From Web Console**: Open **Settings → System & Startup**, toggle **Start Uploader Plus on PC Boot / Login**, and pick **Desktop App (Minimized to Tray)** or **Background Server**.
- **From CLI**:
  ```powershell
  # Windows / Desktop (starts silently in system tray on login)
  .\uploaderplus.exe autostart enable

  # Linux Server / Headless VPS (installs & enables systemd --user unit)
  ./uploaderplus autostart enable --mode server --all -p 8080
  loginctl enable-linger "$USER"   # Optional: start on boot before user login

  # Check status or disable
  ./uploaderplus autostart status
  ./uploaderplus autostart disable
  ```

### Checking for Updates & Publishing Releases
- Update checks are **manual on-demand** (no automatic check on startup) via **Web Console → Settings → System & Startup → Check for Updates**, **System Tray → Check for Updates...**, or CLI (`uploaderplus update`).
- Environment overrides:
  - `UP_UPDATE_REPO=owner/repo` — point updater at a fork/custom repository.
- Pushing any `v*` git tag triggers [.github/workflows/release.yml](.github/workflows/release.yml), building and publishing all Windows & Linux multi-arch binaries plus `checksums.txt`:
  ```powershell
  git tag v2.0.1
  git push origin v2.0.1
  ```

---

## 🌐 Supported Cloud & Video Hosts

Uploader Plus includes built-in pure-Go drivers for 20 cloud storage and video platforms:

| Provider | Type | Driver Path | Capabilities |
| :--- | :--- | :--- | :--- |
| **Google Drive** | Cloud Storage | `pkg/driver/google_drive` | Resumable Chunked Upload, OAuth2, Remote Browse |
| **Microsoft OneDrive** | Cloud Storage | `pkg/driver/onedrive` | Graph API Upload Sessions, OAuth2, Remote Browse |
| **Dropbox** | Cloud Storage | `pkg/driver/dropbox` | Chunked Session Upload, OAuth2, Remote Browse |
| **Cloudflare R2** | Object Storage (S3) | `pkg/driver/cloudflare_r2` | S3 SigV4 Multipart Upload & Auto-Abort |
| **Amazon S3** | Object Storage | `pkg/driver/s3` | Multipart S3 Upload & S3-Compatible Endpoints |
| **Mega.nz** | Encrypted Cloud | `pkg/driver/mega` | Native Mega Crypto API Upload |
| **pCloud** | Cloud Storage | `pkg/driver/pcloud` | OAuth / Login Upload, Multi-Region |
| **PikPak** | Cloud Storage | `pkg/driver/pikpak` | Direct Upload, Hash Dedup, Remote Browse |
| **PikPak Share** | Cloud Storage | `pkg/driver/pikpak` | Public/Protected Share Ingestion & Listing |
| **Proton Drive** | Encrypted Cloud | `pkg/driver/protondrive` | Encrypted Block Stream Upload |
| **Storj DCS** | Decentralized S3 | `pkg/driver/storj` | Gateway S3-Compatible Multipart Upload |
| **TeraBox** | Cloud Storage | `pkg/driver/terabox` | Zero-Copy Superfile2 Upload, Cookie Auth |
| **Akamai NetStorage** | CDN / Storage | `pkg/driver/netstorage` | Akamai HTTP/FTP Upload |
| **FTP / FTPS** | Network Storage | `pkg/driver/ftp` | Pure Go FTP / Explicit FTPS Passive Mode |
| **Doodstream** | Video Streaming | `pkg/driver/doodstream` | Direct Upload, Remote File Manager |
| **Streamtape** | Video Streaming | `pkg/driver/streamtape` | Direct Upload, Remote File Manager |
| **LuluStream** | Video Streaming | `pkg/driver/lulustream` | Direct & FTP Upload, Remote File Manager |
| **MixDrop** | Video Streaming | `pkg/driver/mixdrop` | Direct Upload, Remote File Manager |
| **VOE (voe.sx)** | Video Streaming | `pkg/driver/voe` | Direct API Upload, Remote File Manager |
| **Cloudinary** | Media CDN | `pkg/driver/cloudinary` | Media Asset Upload & Folder Routing |

---

## 🧩 Adding & Deleting a Host Driver

Host drivers are **centralized** around a single Go registry (`internal/host_regiester/registry.go`) that powers both backend WebSocket routes and the SolidJS frontend via the `host/providers` RPC (`assets/src/lib/providers.ts`).

When you add or remove a driver in the registry, all of the following update **automatically** with zero per-page edits:
- WebSocket routes: `host/<id>-files`, `host/<id>-createfolder`, `host/<id>-deletefile`, `host/<id>-deletefolder` (`api/host.go`)
- AutoMotion account lists, Dashboard host counts & badges, and Import/Export config handling
- SolidJS Host Manager provider dropdown & dynamic credential form fields, AutoMotion target selectors, Local File Explorer upload modal, Upload Manager badges, and Cloud Files account sidebar

### ➕ How to Add a Host Driver

1. **Implement the Go driver package** in `pkg/driver/<name>/`:
   - Implement the `config.HostDriver` interface (`Upload`, `CreateFolder`, `DeleteFile`, `DeleteFolder`, `RenameFile`, `RenameFolder`, and `GetFiles`/`GetFolders` returning `config.NewPaginatedList(...)`) plus a cached list helper (e.g., `Get<Name>Files` and optional cursor-based `Get<Name>FilesPage`).
2. **Add config storage** for the new service:
   - Add a `ServiceConfig` field to `HostsConfig` in `internal/config/types.go`.
   - Set its default `UploadURL` in `ensureHostDefaults` in `internal/config/host.go`.
   - Map its canonical ID in `serviceConfigGetters` in `internal/host_regiester/manager.go`.
3. **Register the driver once** in `init()` inside `internal/host_regiester/registry.go`:
   ```go
   RegisterDriver(DriverInfo{
       Name:        "myhost",
       DisplayName: "MyHost",
       OptionLabel: "MyHost (Direct Driver)",
       ShortLabel:  "MH",
       Category:    "cloud", // "video" | "cloud" | "object" | "protocol"
       AccentColor: "teal",  // Tailwind color token (purple, cyan, emerald, sky, blue, orange, teal, amber, violet, fuchsia, indigo, rose, pink)
       UploadURL:   "https://api.myhost.example/upload",
       Aliases:     []string{"my_host"},
       Fields: []FieldSpec{
           {Key: "api_key", Label: "API Key", Placeholder: "Enter MyHost API Key", Type: "password", Required: true, Mono: true},
           {Key: "root_folder_id", Label: "Root Folder ID (Optional)", Placeholder: "Leave blank for root"},
       },
       NewDriver: func(cfg UploadConfig) HostDriver {
           return myhost.NewMyHostManager(cfg)
       },
       ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
           return myhost.GetMyHostFiles(cfg, folderID, noCache)
       },
       // Optional: wire upstream cursor pagination (falls back to ListFiles if omitted)
       ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
           return myhost.GetMyHostFilesPage(cfg, folderID, pageToken, noCache)
       },
   })
   ```
4. **(Optional) Add a custom SVG icon**:
   - Add a `case "myhost":` entry in `getHostIcon` inside `assets/src/components/Icons.tsx` (if omitted, the UI automatically falls back to a generic cloud icon).
   - *(Optional)* Add an entry to `FALLBACK_PROVIDERS` in `assets/src/lib/providers.ts` for instant pre-WebSocket rendering, and rebuild frontend assets with `npm run check`.

### ➖ How to Delete a Host Driver

1. Delete the driver package directory `pkg/driver/<name>/`.
2. Remove its `RegisterDriver(...)` call and import from `internal/host_regiester/registry.go` (and any wrapper aliases in `internal/host_regiester/facade_*.go` or `oauth.go` if it had OAuth).
3. Remove its entry from `serviceConfigGetters` (`internal/host_regiester/manager.go`), `ensureHostDefaults` (`internal/config/host.go`), and `HostsConfig` (`internal/config/types.go`).
4. *(Optional)* Remove its `case "<name>":` icon from `assets/src/components/Icons.tsx` and its fallback entry from `assets/src/lib/providers.ts`.
5. Run verification:
   ```powershell
   npm run check
   go test -count=1 ./internal/... ./api ./pkg/...
   ```

---

## 🏗️ Architecture

```mermaid
flowchart TD
    subgraph Client ["Native Desktop (Wails v3) & Browser Control Plane"]
        WAILS["Wails v3 Window + System Tray + Single Instance"]
        UI["Embedded SolidJS + TypeScript SPA (Vite 6 + Tailwind v4)"]
        WSC["SockR WebSocket Client"]
        WAILS --> UI
        UI <--> WSC
    end

    subgraph Server ["Uploader Plus Core (Pure Go 1.27)"]
        CLI["Cobra CLI (desktop / serve / public / daemon / autostart / update)"]
        HTTP["HTTP Server (:8080) + CrashGuard Middleware"]
        HUB["SockR WebSocket Hub"]
        AUTH["Bcrypt Session & Token Authenticator"]

        CLI --> HTTP
        HTTP --> HUB
        HUB --> AUTH

        subgraph CoreEngines ["Core Engines"]
            DM["Central Download Manager"]
            HTTP_DL["Segmented HTTP / HLS Downloader"]
            BT_DL["BitTorrent Engine (anacrolix/torrent)"]
            AUTOMOTION["AutoMotion Pipeline"]
            UQ["Upload Queue & Worker Pool"]
        end

        subgraph SystemServices ["System & Resilience Services"]
            DB[("SQLite WAL (modernc.org/sqlite)")]
            SYS["Sysinfo Telemetry + Token-Bucket Limiter"]
            UPD["GitHub Releases Auto-Updater (SHA-256)"]
            AUTO["PC Boot Autostart (Win Reg / systemd / XDG / LaunchAgent)"]
            CRASH["CrashGuard Panic Recovery (data/crashes/)"]
            LOCAL_FS[("Jailed Local FS (.part Atomic Writer)")]
        end

        subgraph Drivers ["20 Native Drivers (pkg/driver)"]
            D_CLOUD["Cloud Storage (Drive, OneDrive, Dropbox, MEGA, Proton...)"]
            D_S3["Object S3 (R2, S3, Storj)"]
            D_VIDEO["Video Hosts & FTP (Streamtape, Dood, VOE, Lulu, FTP...)"]
        end

        AUTH <--> DM
        DM --> HTTP_DL
        DM --> BT_DL
        DM <--> DB
        HTTP_DL --> LOCAL_FS
        BT_DL --> LOCAL_FS

        DM -- "Lifecycle Events" --> AUTOMOTION
        AUTOMOTION --> UQ
        UQ --> Drivers
        Drivers --> D_CLOUD
        Drivers --> D_S3
        Drivers --> D_VIDEO

        SYS -. "Telemetry & Rate Limits" .-> HUB
        UPD -. "Update RPC" .-> HUB
        AUTO -. "Startup RPC" .-> HUB
    end

    WSC <== "Bi-directional JSON-RPC & Telemetry" ==> HUB
```

---

## 🌳 Project Structure & Tree

```text
uploader-plus/
├── .github/workflows/
│   └── release.yml                    # Multi-arch Windows + Linux GitHub Releases pipeline
├── api/                               # WebSocket (SockR) and HTTP API controllers
│   ├── auth.go                        # Bcrypt auth, persistent SQLite sessions, credential rotation
│   ├── automotion.go                  # AutoMotion rules & unified upload queue endpoints
│   ├── autostart.go                   # PC boot autorun status/toggle RPC endpoints
│   ├── client_errors.go               # Frontend ErrorBoundary telemetry endpoint & Diagnostics API
│   ├── dashboard.go                   # Real-time system telemetry and metrics
│   ├── download*.go                   # Modular Download Manager endpoints (add, actions, helpers)
│   ├── filemanager.go                 # Symlink-jailed file browser & HTTP 206 streaming
│   ├── host*.go                       # Dynamic driver routes (`host/providers`, CRUD, paginated browse, OAuth 2.0, import/export)
│   ├── notification.go                # System alerts and notification history
│   ├── settings.go                    # Hot-reloadable config.toml settings API
│   ├── torrent.go                     # BitTorrent task controls and file priorities
│   └── update.go                      # Manual GitHub Releases update-check & update-apply RPC
├── assets/                            # Embedded Web Console SPA (SolidJS + TypeScript + Vite 6 + Tailwind v4)
│   ├── embed.go                       # //go:embed all:dist filesystem for single-file standalone binaries
│   ├── dist/                          # Production Vite bundle embedded into the Go binary
│   └── src/
│       ├── components/                # Sidebar (Dark/White theme toggle & Update badge), DialogHost, ErrorBoundary, Icons
│       ├── lib/                       # providers.ts (live backend driver registry), ws.ts, signal.ts, dialog.ts, theme.ts
│       ├── page/                      # Dashboard, Downloads, AutoMotion, Uploads, Hosts, Cloud Files, Local Files, Settings
│       ├── App.tsx                    # SolidJS router, global error hooks & WebSocket/providers bootstrap
│       └── index.css                  # Tailwind CSS v4 theme & Dark/White mode overrides
├── docs/                              # Static portfolio & technical documentation site
├── internal/
│   ├── app/                           # Backend lifecycle, HTTP/WS server, embedded SPA handler
│   ├── autostart/                     # Cross-platform PC boot autorun (Windows/Linux/macOS)
│   ├── automotion/                    # Event-driven post-download upload automation
│   ├── bandwidth/                     # Global and per-task token-bucket limiters
│   ├── cli/                           # Modular Cobra CLI (root, public/private, daemon, autostart, update, system)
│   ├── config/                        # TOML configuration loader (`ServerHost`/`ServerPort`), `PaginationMeta`/`PaginatedList`
│   ├── copy/                          # Cross-host streaming/buffered copy with HTML/error validation & host capability guards
│   ├── crashguard/                    # Panic recovery & timestamped crash reports (data/crashes/)
│   ├── daemon/                        # Detached background daemon process manager (PID/state/logs)
│   ├── desktop/                       # Modular Wails v3 desktop app (window, tray, update, actions, WebView probe)
│   ├── engine/                        # Multi-segment HTTP/HLS & BitTorrent download engines
│   ├── events/                        # Decoupled pub/sub EventBus
│   ├── filemanager/                   # Symlink-safe local filesystem manager
│   ├── host_regiester/                # Unified host manager & driver registry
│   ├── persistence/                   # Modular Pure-Go SQLite WAL repository (downloads, uploads, hosts, auth, system)
│   ├── sysinfo/                       # Cross-platform CPU, RAM, & Disk telemetry
│   ├── updater/                       # GitHub Releases semver checker, SHA-256 verifier, binary swap
│   ├── uploadqueue/                   # Concurrent upload worker pool
│   └── version/                       # Build-injected version & default release repo metadata
├── pkg/
│   ├── driver/                        # 20 built-in cloud & video storage drivers
│   ├── logger/                        # Structured logging (zerolog)
│   ├── requests/                      # Resilient HTTP client with retries
│   └── sockr/                         # Bi-directional JSON-RPC WebSocket framework
├── scripts/
│   ├── build.ps1                      # Windows PowerShell multi-arch builder (x64, ARM64, x86 + EXE icon)
│   ├── build-linux.sh                 # Linux native desktop / headless multi-arch builder
│   └── genicon/                       # Pure-Go Windows COFF .syso & .ico logo resource generator
├── config.example.toml                # Reference configuration template
├── go.mod / go.sum                    # Go 1.27 module definition
├── main.go                            # Entry point (CrashGuard + Cobra CLI)
└── README.md                          # Project documentation
```

---

## 📦 Packages & Dependencies

### Backend (Go)

| Package | Version | Purpose |
| :--- | :--- | :--- |
| **[`github.com/wailsapp/wails/v3`](https://v3.wails.io/)** | `v3.1.0` | Native cross-platform WebView desktop window, System Tray, dialogs, and Single Instance. |
| **[`github.com/spf13/cobra`](https://github.com/spf13/cobra)** | `v1.10.2` | Structured CLI subcommands (`desktop`, `serve`, `public`, `private`, `daemon`, `autostart`, `update`, etc.). |
| **[`github.com/anacrolix/torrent`](https://github.com/anacrolix/torrent)** | `v1.61.0` | Production-grade BitTorrent client with DHT, PEX, UPnP, and uTP support. |
| **[`modernc.org/sqlite`](https://gitlab.com/cznic/sqlite)** | `v1.44.3` | **Pure Go, CGO-free** embedded SQLite database driver for full cross-platform portability. |
| **[`github.com/gorilla/websocket`](https://github.com/gorilla/websocket)** | `v1.5.3` | Low-latency, full-duplex WebSocket transport powering the **SockR** RPC protocol. |
| **[`github.com/pelletier/go-toml/v2`](https://github.com/pelletier/go-toml)** | `v2.3.1` | Fast, compliant TOML parser and serializer for `config.toml`. |
| **[`github.com/rs/zerolog`](https://github.com/rs/zerolog)** | `v1.35.1` | High-performance, zero-allocation structured logging. |
| **[`golang.org/x/crypto`](https://pkg.go.dev/golang.org/x/crypto)** | `v0.57.0` | Bcrypt password hashing and cryptographic primitives. |
| **[`golang.org/x/sys`](https://pkg.go.dev/golang.org/x/sys)** | `v0.48.0` | Windows Startup Registry (`HKCU\...\Run`) and OS hardware metrics across Windows/UNIX. |
| **[`golang.org/x/time`](https://pkg.go.dev/golang.org/x/time)** | `v0.14.0` | Token-bucket rate limiters for global/per-task bandwidth throttling and API pacing. |
| **[`github.com/jlaffaye/ftp`](https://github.com/jlaffaye/ftp)** | `v0.2.4` | Pure Go FTP/FTPS client supporting passive streaming uploads. |

### Frontend

| Technology | Purpose |
| :--- | :--- |
| **SolidJS + TypeScript** | Fine-grained reactive UI compiled via `vite-plugin-solid` with zero virtual DOM overhead. |
| **Tailwind CSS v4** | Utility-first styling engine (`@tailwindcss/vite`) with Dark & White theme toggle and custom modal dialogs. |
| **Vite 6 + `//go:embed`** | Compiles `assets/src/` into `assets/dist/` (`npm run check`), embedded directly into the single Go binary. |

---

## ⚙️ Configuration

### 1. `config.toml` (Global Engine Settings)
Auto-generated on first run and hot-reloadable from **Settings** in the Web Console:

```toml
ServerHost = '127.0.0.1'          # Default bind address ('0.0.0.0' for public/LAN IP access via `uploaderplus public`)
ServerPort = 8080                 # Default HTTP/WebSocket port (update via `uploaderplus config set-port <port>`)
DownloadPath = 'UploaderPlus'     # Relative to user Downloads or absolute path
AutoCreateFolder = false          # Automatically create subfolders for multi-file downloads
DeleteAfterUpload = false         # Delete local file only after ALL AutoMotion targets succeed
Timeout = 30                      # Network timeout (seconds)
ChunkSize = 33554432              # Chunk buffer size (32 MiB)
Retry = 5                         # Max transient retries
MaxActiveDownloads = 5            # Concurrent download tasks
MaxActiveUploads = 5              # Concurrent upload tasks
GlobalDownloadLimit = 0           # Global download limit in bytes/sec (0 = unlimited)
GlobalUploadLimit = 0             # Global upload limit in bytes/sec (0 = unlimited)
DefaultConnections = 8            # Initial HTTP connections per download
MaxSegments = 32                  # Max dynamic work-stealing segments
EnableDynamicSplitting = true     # Dynamically split slowest active segments
MinSplitSizeMB = 1                # Minimum remaining bytes to split
ChunkBufferSizeKB = 64            # Memory buffer size per segment

# BitTorrent Settings
TorrentPort = 0                   # 0 = Random listening port
EnableDHT = true                  # Distributed Hash Table peer discovery
EnablePEX = true                  # Peer Exchange
EnableUPnP = true                 # Automatic router port mapping
MaxPeersPerTorrent = 80           # Peer connection ceiling per torrent
AllowSeeding = false              # Continue seeding after download completes
```

### 2. Environment Variables
- `UP_AUTH_USERNAME` / `UP_AUTH_PASSWORD` — Seed or override Web Console login credentials.
- `UP_UPDATE_REPO=owner/repo` — Override GitHub Releases repository for manual self-updates.
- `UP_USE_EMBED_ASSETS=1` — Force embedded SPA assets even when `./assets` exists on disk.

---

## 🚀 Getting Started

### Prerequisites
- **Go 1.21+** (Go 1.27 recommended) — `assets/dist/` is committed so building the Go binary does **not** require Node.js unless editing the frontend.
- **Node.js 20+** *(only needed when modifying `assets/src/`)* — run `npm run check` (ESLint, TypeScript `tsc --noEmit`, and `vite build`) before rebuilding Go.
- **Zero CGO required** for Windows desktop (`amd64`/`arm64`/`386`) and Linux headless builds. *(Linux native WebView desktop builds optionally use GTK3 + WebKit2GTK 4.1.)*

### Build & Run on Windows (PowerShell)

```powershell
git clone https://github.com/mahbubmaruf178/uploader-plus.git
cd uploader-plus

# Build ALL Windows desktop (x64, ARM64, x86 with embedded logo icon) + Linux headless targets
.\scripts\build.ps1

# Or build a single architecture (e.g. Windows x64 only)
.\scripts\build.ps1 -Target windows -Arch x64

# Launch Native Desktop App (or double-click uploaderplus.exe in Explorer — zero terminal window)
.\uploaderplus.exe
```

### Build & Run on Linux

```bash
git clone https://github.com/mahbubmaruf178/uploader-plus.git
cd uploader-plus

# Auto-detects GTK3/WebKitGTK for native desktop (auto-falls back to server if no display),
# or compiles a zero-CGO headless server binary
./scripts/build-linux.sh auto

# Build all Linux headless architectures (amd64/x64, arm64, 386/x86)
ARCH=all ./scripts/build-linux.sh headless

# Run control plane
./dist/uploaderplus-linux-amd64
```

### Multi-Architecture Output Matrix (`dist/`)

| Binary | Platform & Architecture | Runtime Mode |
| :--- | :--- | :--- |
| `dist/uploaderplus-windows-amd64.exe` | Windows x64 (Intel & AMD 64-bit) | Wails v3 Native GUI + Logo Icon |
| `dist/uploaderplus-windows-arm64.exe` | Windows ARM64 | Wails v3 Native GUI + Logo Icon |
| `dist/uploaderplus-windows-386.exe` | Windows x86 (32-bit) | Wails v3 Native GUI + Logo Icon |
| `dist/uploaderplus-linux-amd64` | Linux x64 (Intel & AMD 64-bit) | Native WebView (auto-fallback) / Headless |
| `dist/uploaderplus-linux-arm64` | Linux ARM64 | Pure-Go Headless Server |
| `dist/uploaderplus-linux-386` | Linux x86 (32-bit) | Pure-Go Headless Server |

---

## 🔒 Security & API Integration

- **Bcrypt & Session Revocation**: Passwords are stored with bcrypt in SQLite (`data/downloads.db`). Logging out or rotating credentials immediately invalidates session tokens and drops linked WebSocket clients.
- **HTTP Endpoints**:
  - `GET /` — Serves the embedded SPA with session bootstrap injection.
  - `GET /ws` — SockR WebSocket RPC endpoint (`downloads`, `uploads`, `automotion`, `host/providers`, `telemetry`, `system/update-*`, `system/autostart-*`, `system/client-errors`).
  - `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/status` · `POST /api/auth/credentials`
  - `POST /api/client-errors` — Frontend `<ErrorBoundary>` crash & unhandled error reporting into SQLite (`client_errors`).
  - `POST /api/upload` — Multipart direct file upload into local storage.
  - `GET /api/files/download` · `GET /api/files/stream` — Direct download and sandboxed HTTP 206 Range media streaming.

---

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.
