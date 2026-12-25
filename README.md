<div align="center">

<img src="assets/public/favicon.svg" alt="Uploader Plus" width="88" height="88" />

# Uploader Plus

[![Version](https://img.shields.io/badge/Version-v2.0.0-10B981?style=flat&logo=github&logoColor=white)](https://github.com/mahbubmaruf178/uploader-plus/releases/latest)
[![Website](https://img.shields.io/badge/Website-Live%20Docs-0EA5E9?style=flat&logo=cloudflare&logoColor=white)](https://uploader-plus.marufsarker178.workers.dev/)
![Platforms](https://img.shields.io/badge/Platforms-Windows%20%7C%20Linux-2563EB?style=flat&logo=linux&logoColor=white)
![Hosts](https://img.shields.io/badge/Supported%20Hosts-51%20Cloud%20%26%20Video-10B981?style=flat&logo=icloud&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-6366F1?style=flat&logo=opensourceinitiative&logoColor=white)

**An all-in-one download manager, torrent client, and multi-cloud file manager — download videos and files at full speed, automatically upload them to 50+ cloud & video hosts, and compare, copy, or sync folders across all your accounts from one desktop or web app.**

[Website](https://uploader-plus.marufsarker178.workers.dev/) • [Showcase](#-showcase) • [Download](#-download--quick-start) • [System Requirements](#-system-requirements) • [What It Does](#-what-you-can-do) • [Supported Cloud & Video Hosts](#-supported-cloud--video-hosts) • [Supported Video Sites](#-supported-video-sites) • [Quick Guides](#-quick-guides) • [Thanks To](#-thanks-to)

</div>

---

## 🖼️ Showcase

<p align="center">
  <img src="docs/screenshots/dashboard.svg" alt="Uploader Plus Dashboard" width="100%" />
  <br />
  <sub><b>Dashboard</b> — Live speeds, active transfers, cloud summary, and system health</sub>
</p>

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/download-manager.svg" alt="Download Manager" width="100%" />
      <br />
      <sub><b>Download Manager</b> — Multi-part HTTP, video links, and BitTorrent</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/folder-compare.svg" alt="Visual Folder Compare" width="100%" />
      <br />
      <sub><b>Visual Folder Compare</b> — Side-by-side diff, copy (skip exists), and sync</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/upload-automotion.svg" alt="Auto-Upload (AutoMotion)" width="100%" />
      <br />
      <sub><b>Auto-Upload (AutoMotion)</b> — Automated cloud routing with backup failover</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/file-explorer.svg" alt="Cloud & Local File Explorer" width="100%" />
      <br />
      <sub><b>Cloud & Local File Explorer</b> — Copy, move, rename, and URL-to-Cloud</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/host-manager.svg" alt="Host Manager (51 Providers)" width="100%" />
      <br />
      <sub><b>Host Manager</b> — Connect unlimited accounts across 51 cloud &amp; video hosts</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/settings-security.svg" alt="Settings & Security" width="100%" />
      <br />
      <sub><b>Settings &amp; Security</b> — Engines, bandwidth limits, storage, and auth</sub>
    </td>
  </tr>
</table>

---

## 🚀 What You Can Do

### ⬇️ Fast File, Video & Torrent Downloads
- **Faster HTTP & Video Downloads**: Splits large files into up to 32 parallel parts for maximum speed, supports pause/resume, and lets you refresh expired download links without losing progress.
- **Paste Any Video Page Link**: Paste links from YouTube, TikTok, Instagram, Facebook, X/Twitter, Reddit, Vimeo, Twitch, and more to pick your video quality and download directly.
- **Built-In Torrent Client**: Add magnet links or `.torrent` files, pick which specific files inside a torrent to download, and monitor live speeds and peers.
- **Cloud → PC Downloads**: Right-click any file in your connected cloud storage and download it at full multi-part speed with pause/resume.

### ☁️ Manage & Copy Across 50+ Clouds
- **One Place for All Your Accounts**: Browse, search, sort, rename, organize, and check remaining storage space across Google Drive, OneDrive, Dropbox, MEGA, TeraBox, PikPak, Proton Drive, pCloud, Cloudflare R2, Amazon S3, FTP, and video hosts.
- **Copy & Move Between Clouds**: Copy or move files directly from one cloud account to another — no need to download to your PC first and re-upload.
- **Visual Folder Comparison**: Compare any two folders side by side (**Local ↔ Cloud**, **Cloud ↔ Cloud**, or **Local ↔ Local**), spot missing, newer, or different files instantly, and copy (skip if exists), move, sync, rename, or delete in one click.
- **Paste URL → Save Straight to Cloud**: Paste any direct file or video stream link and send it straight into your Google Drive, OneDrive, Dropbox, R2, or S3 without using your PC or VPS disk space.
- **Folder Copy & Sync + Cloud Task Runner *(Beta)***: Copy or mirror entire cloud folders with a safe dry-run preview first, or save a recurring folder watcher in **Task Runner** to automatically sync newly added files.

### ⚡ Automatic Cloud Uploads (AutoMotion)
- **Set It and Forget It**: Automatically upload finished downloads to one or more cloud/video accounts based on file type (for example, send `.mp4` videos to Google Drive + Doodstream, and `.zip` archives to MEGA).
- **Automatic Backup Failover**: If an account runs out of space or hits a rate limit, Uploader Plus can automatically switch to your backup account or host.
- **Optional Auto-Cleanup**: Free up local disk space automatically — files are only removed after *every* chosen upload succeeds.


## 📥 Download & Quick Start

Grab the latest ready-to-use app from the **[Releases Page](https://github.com/mahbubmaruf178/uploader-plus/releases/latest)**:

### ⚡ Automatic Setup (Linux / VPS)

```bash
# Using wget
wget -qO- https://raw.githubusercontent.com/mahbubmaruf178/uploader-plus/main/scripts/install.sh | bash

# Or using curl
curl -fsSL https://raw.githubusercontent.com/mahbubmaruf178/uploader-plus/main/scripts/install.sh | bash

# VPS quick setup: expose on port 8080, enable startup on boot, and start daemon
wget -qO- https://raw.githubusercontent.com/mahbubmaruf178/uploader-plus/main/scripts/install.sh | bash -s -- --public --port 8080 --autostart --start
```

> Pass `--desktop` on Linux x64 to install the desktop binary instead of the headless server build, or `--version v2.0.0` to pin a release.

### 📦 Manual Downloads

| Your Device | File to Download | How to Start |
| :--- | :--- | :--- |
| **Windows (64-bit — most PCs)** | `UploaderPlus-Windows-x64.exe` | Double-click to open the desktop app |
| **Windows (ARM64)** | `UploaderPlus-Windows-arm64.exe` | Double-click to open the desktop app |
| **Windows (32-bit)** | `UploaderPlus-Windows-x86.exe` | Double-click to open the desktop app |
| **Linux Desktop (64-bit)** | `UploaderPlus-Linux-x64` | `chmod +x` and run to open desktop app (or web UI) |
| **Linux Server / VPS (64-bit)** | `UploaderPlus-Linux-x64-headless` | Run `./UploaderPlus-Linux-x64-headless serve --all` |
| **Linux Server / VPS (ARM64)** | `UploaderPlus-Linux-arm64-headless` | Run `./UploaderPlus-Linux-arm64-headless serve --all` |
| **Linux Server / VPS (32-bit)** | `UploaderPlus-Linux-x86-headless` | Run `./UploaderPlus-Linux-x86-headless serve --all` |

> **Tip:** On Windows, double-clicking `UploaderPlus-Windows-x64.exe` opens the desktop window cleanly with no black terminal window. Closing the window lets you minimize it to the **System Tray** so downloads and uploads keep running in the background.

---

## 💻 System Requirements

- **OS**: Windows 10/11 (`64-bit`, `ARM64`, `32-bit` — uses built-in WebView2), Linux Desktop (GTK 4 & WebKitGTK 6.0), or any Linux VPS (headless, no GUI required)
- **CPU**: 1+ core *(2+ cores recommended)*
- **RAM**: 512 MB *(256 MB headless VPS; 1 GB+ recommended)*
- **Storage**: ~100 MB for the app + space for downloads
- **Extras**: None required — single standalone app *(optional `yt-dlp` for extra video sites)*

---

## 🌐 Supported Cloud & Video Hosts

Connect unlimited accounts in **Host Manager** across all **51 supported providers**:

- **Cloud Drives (10)**: Google Drive, Microsoft OneDrive, Dropbox, Proton Drive, Telegram Cloud, MEGA, pCloud, PikPak, PikPak Share, TeraBox
- **S3-Compatible Object Storage (33)**: Amazon S3, Cloudflare R2, Wasabi, MinIO, DigitalOcean Spaces, Google Cloud Storage S3, Storj, IDrive e2, Scaleway, Linode, Huawei OBS, Alibaba Cloud OSS, Tencent Cloud COS, IBM COS, Synology C2, Seagate Lyve, IONOS, StackPath, Ceph, Arvan, Selectel, Outscale, Magalu, Leviia, Liara, RackCorp, SeaweedFS, DreamHost, Petabox, China Mobile, Qiniu, Custom S3 Server, Other S3 Compatible
- **Video Hosts (5)**: Doodstream, Streamtape, VOE (voe.sx), LuluStream, MixDrop
- **FTP & CDN (3)**: FTP / FTPS, Akamai NetStorage, Cloudinary

---

## 🎬 Supported domains for auto-download

Just paste a video link into **Download Manager → Add Download** and pick your preferred quality:

- **Mainstream & Social**: YouTube (videos, Shorts, embeds), TikTok, X / Twitter, Instagram (Reels, Posts, TV), Facebook, Reddit, Vimeo, Dailymotion, Twitch, Bilibili, Rumble, Streamable, RedGifs, Imgur, VK, OK.ru, Kick, Loom, BitChute, Odysee
- **Tube & 18+**: Pornhub / Thumbzilla, XVideos, XNXX, xHamster, SpankBang, RedTube, YouPorn, Tube8, Eporner, TNAFlix, EmpFlix, MovieFap, Motherless, Beeg, Txxx, Upornia, HClips, VJAV, HotMovs, DrTuber, Nuvid, SunPorno, AnySex, 4Tube, PornTube
- **Direct Links & Fallback**: Any direct file or stream link (`.mp4`, `.mkv`, `.webm`, `.m3u8`, `.mp3`, `.zip`, `.rar`, `.iso`, `.torrent`) downloads at full multi-connection speed; optional `yt-dlp` is used as a backup for extra sites.

---

## 📖 Quick Guides

### 1. Connect Your Cloud Accounts
1. Open **Host Manager** from the left sidebar.
2. Click **Add Account** and pick your cloud or video service.
3. For **Google Drive, OneDrive, Dropbox, or pCloud**, click the sign-in button to connect in your browser. For other services, paste your API key or login details and click **Save**.
4. You can add multiple accounts for the same provider and check remaining storage quota right on each card.

### 2. Copy Files, Compare Folders & Sync Between Clouds
- **Single file**: Open **Cloud Files**, right-click any file, choose **Copy** or **Cut**, open your destination cloud folder, and click **Paste**.
- **Compare folders side by side**: Open **Folder Compare** from the sidebar (or click **⇄ Compare Folders** inside **Cloud Files**), pick any Local or Cloud folder on each pane, filter by **Left Only / Right Only / Different / Identical**, and run one-click **Copy (Skip if Exists)**, **Move**, or **Recursive Folder Sync**.
- **Entire folder (1-time)**: Right-click any cloud folder → **Folder Copy / Sync**, choose **Copy**, **Sync (Mirror)**, or **Move**, click **Dry-Run Preview** to check what will transfer, then click **Run**.
- **Auto-watch a folder *(Beta)***: Open **Task Runner** (or click **+ Save to Task Runner** inside the Folder Sync popup) to automatically check a cloud folder on a schedule and copy newly added files.
- **Direct URL → Cloud**: In **Cloud Files**, click **URL → Cloud** to stream a download link straight into your current cloud folder without using local disk space.

### 3. Auto-Upload Finished Downloads (AutoMotion)
1. Open **Auto Motion** from the left sidebar.
2. Click **Add Target**, choose one of your connected host accounts, set the destination folder, and pick file extensions (e.g., `mp4, mkv` or leave blank for all files).
3. *(Optional)* Add a backup account for automatic failover if your main account hits a limit.
4. From now on, whenever a download or torrent file finishes, Uploader Plus uploads it automatically.

### 4. Access Uploader Plus From Your Phone or Another PC
By default, Uploader Plus is only accessible on your own computer (`127.0.0.1:8080`). To open it from another device on your Wi-Fi or server IP:

```powershell
# Turn on network / LAN access and print your reachable IP links
.\UploaderPlus-Windows-x64.exe public

# Or use a custom port (for example 9090) and start immediately
.\UploaderPlus-Windows-x64.exe public -p 9090 --run

# Turn off network access (switch back to this PC only)
.\UploaderPlus-Windows-x64.exe private
```

> **Security Tip:** Before opening remote access, set a username and password in **Settings → Security**.

### 5. Start Automatically on Boot & Check for Updates
- **Start with PC**: Right-click the System Tray icon → **Start on PC Boot (Minimized)**, or toggle it in **Settings → System & Startup**.
- **Check for Updates**: Click **Check** at the bottom of the sidebar, open **Settings → System & Startup → Check for Updates**, or right-click the tray icon → **Check for Updates...**. Updates are only checked when you click — never silently in the background.

### 6. Handy Command-Line Shortcuts
If you prefer the terminal or run Uploader Plus on a Linux VPS:

| Command | What It Does |
| :--- | :--- |
| `uploaderplus` | Launch the desktop app (automatically runs web server on headless Linux) |
| `uploaderplus serve --all -p 8080` | Run in web-server mode accessible on your network/VPS |
| `uploaderplus public` / `private` | Turn LAN/IP access on or off |
| `uploaderplus config set-port 9090` | Change the default port |
| `uploaderplus daemon start \| stop \| status` | Run and manage in the background |
| `uploaderplus autostart enable \| disable` | Turn startup on PC/VPS boot on or off |
| `uploaderplus update` | Check for and install the latest release |

---

## 💜 Thanks To

| Project | Purpose |
| :--- | :--- |
| **[Wails v3](https://v3.wails.io/)** | Native lightweight desktop window & System Tray |
| **[anacrolix/torrent](https://github.com/anacrolix/torrent)** | Fast built-in BitTorrent engine |
| **[yt-dlp](https://github.com/yt-dlp/yt-dlp)** | Inspiration for built-in video extractors & optional fallback |
| **[SolidJS](https://www.solidjs.com/) & [Tailwind CSS](https://tailwindcss.com/)** | Fast, responsive web & desktop interface |

---

<details>
<summary><strong>🛠️ Building from Source (Optional — for Developers)</strong></summary>

Requires **Go 1.21+** (Go 1.27 recommended) and **Node.js 20+** (both build scripts automatically compile `assets/src/` into `assets/dist/`).

```powershell
# Windows (builds desktop apps for x64, ARM64, x86 + Linux headless binaries)
git clone https://github.com/mahbubmaruf178/uploader-plus.git
cd uploader-plus
.\scripts\build.ps1
```

```bash
# Linux (auto-detects GTK4/WebKitGTK 6.0 desktop or builds headless server)
git clone https://github.com/mahbubmaruf178/uploader-plus.git
cd uploader-plus
./scripts/build-linux.sh auto
```

</details>

---

## 📄 License

Distributed under the **MIT License**. Free to use, modify, and share.
