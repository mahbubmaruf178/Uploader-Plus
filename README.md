# Uploader Plus

<div align="center">

![Version](https://img.shields.io/badge/Version-v1.0.0--beta-f59e0b?style=flat)
![Platforms](https://img.shields.io/badge/Platforms-Windows%20%7C%20Linux-2563EB)
![Hosts](https://img.shields.io/badge/Supported%20Hosts-20%20Cloud%20%26%20Video-10B981)
![License](https://img.shields.io/badge/License-MIT-6366F1)

**Download faster. Copy between clouds. Auto-upload everywhere — all from one simple desktop & web app.**

[Download](#-download--quick-start) • [What It Does](#-what-you-can-do) • [Supported Cloud & Video Hosts](#-supported-cloud--video-hosts) • [Supported Video Sites](#-supported-video-sites) • [Quick Guides](#-quick-guides) • [Thanks To](#-thanks-to)

</div>

---

## ✨ What is Uploader Plus?

**Uploader Plus** is an all-in-one desktop and web app that brings your **downloads**, **torrents**, **local files**, and **20 cloud & video accounts** together in one clean dashboard.

No messy plugins, no monthly subscription, and no complicated setup — just download **one app file**, open it, and start downloading, syncing, and uploading right away.

---

## 🚀 What You Can Do

### ⬇️ Fast File, Video & Torrent Downloads
- **Faster HTTP & Video Downloads**: Splits large files into up to 32 parallel parts for maximum speed, supports pause/resume, and lets you refresh expired download links without losing progress.
- **Paste Any Video Page Link**: Paste links from YouTube, TikTok, Instagram, Facebook, X/Twitter, Reddit, Vimeo, Twitch, and more to pick your video quality and download directly.
- **Built-In Torrent Client**: Add magnet links or `.torrent` files, pick which specific files inside a torrent to download, and monitor live speeds and peers.
- **Cloud → PC Downloads**: Right-click any file in your connected cloud storage and download it at full multi-part speed with pause/resume.

### ☁️ Manage & Copy Across 20 Clouds
- **One Place for All Your Accounts**: Browse, search, sort, rename, organize, and check remaining storage space across Google Drive, OneDrive, Dropbox, MEGA, TeraBox, PikPak, Proton Drive, pCloud, Cloudflare R2, Amazon S3, FTP, and video hosts.
- **Copy & Move Between Clouds**: Copy or move files directly from one cloud account to another — no need to download to your PC first and re-upload.
- **Paste URL → Save Straight to Cloud**: Paste any direct file or video stream link and send it straight into your Google Drive, OneDrive, Dropbox, R2, or S3 without using your PC or VPS disk space.
- **Folder Copy & Sync + Cloud Task Runner *(Beta)***: Copy or mirror entire cloud folders with a safe dry-run preview first, or save a recurring folder watcher in **Task Runner** to automatically sync newly added files.

### ⚡ Automatic Cloud Uploads (AutoMotion)
- **Set It and Forget It**: Automatically upload finished downloads to one or more cloud/video accounts based on file type (for example, send `.mp4` videos to Google Drive + Doodstream, and `.zip` archives to MEGA).
- **Automatic Backup Failover**: If an account runs out of space or hits a rate limit, Uploader Plus can automatically switch to your backup account or host.
- **Optional Auto-Cleanup**: Free up local disk space automatically — files are only removed after *every* chosen upload succeeds.

### 🎛️ Designed for Everyday Comfort
- **Speed Limits & Schedules**: Limit download/upload speeds anytime, or set a schedule (e.g., full speed overnight, slower during work hours).
- **Dark & Light Mode**: Switch themes in one click from the sidebar.
- **System Tray & Auto-Start**: Minimize to your system tray, start automatically when your PC boots, and check for updates with one click.
- **Access From Any Device**: Use it privately on your PC, or turn on LAN / remote access to control your downloads from your phone, tablet, or server.
- **100% Private & Local**: Runs completely on your own computer or VPS — your accounts, links, and files stay under your control with optional password protection.

---

## 📥 Download & Quick Start

Grab the latest ready-to-use app from the **[Releases Page](https://github.com/mahbubmaruf178/uploader-plus/releases/tag/v1.0.0-beta)**:

| Your Device | File to Download | How to Start |
| :--- | :--- | :--- |
| **Windows (64-bit — most PCs)** | `uploaderplus-windows-amd64.exe` | Double-click to open the desktop app |
| **Windows (ARM64)** | `uploaderplus-windows-arm64.exe` | Double-click to open the desktop app |
| **Windows (32-bit)** | `uploaderplus-windows-386.exe` | Double-click to open the desktop app |
| **Linux Desktop (64-bit)** | `uploaderplus-linux-amd64` | `chmod +x` and run to open desktop app (or web UI) |
| **Linux Server / VPS (64-bit)** | `uploaderplus-linux-amd64-headless` | Run `./uploaderplus-linux-amd64-headless serve --all` |
| **Linux Server / VPS (ARM64)** | `uploaderplus-linux-arm64-headless` | Run `./uploaderplus-linux-arm64-headless serve --all` |

> **Tip:** On Windows, double-clicking `uploaderplus.exe` opens the desktop window cleanly with no black terminal window. Closing the window lets you minimize it to the **System Tray** so downloads and uploads keep running in the background.

---

## 🌐 Supported Cloud & Video Hosts

Connect as many accounts as you want in **Host Manager**:

| Provider | Category | What You Can Do |
| :--- | :--- | :--- |
| **Google Drive** | Cloud Storage | 1-click sign-in, browse folders, copy/sync, large file uploads |
| **Microsoft OneDrive** | Cloud Storage | 1-click sign-in, browse folders, copy/sync, large file uploads |
| **Dropbox** | Cloud Storage | 1-click sign-in, browse folders, copy/sync, large file uploads |
| **MEGA** | Encrypted Cloud | End-to-end encrypted cloud storage & folder browsing |
| **pCloud** | Cloud Storage | 1-click sign-in or login, multi-region uploads & direct links |
| **PikPak** | Cloud Storage | Fast direct upload, deduplication & folder browsing |
| **PikPak Share** | Cloud Storage | Browse & copy public or password-protected PikPak shares |
| **Proton Drive** | Encrypted Cloud | Privacy-focused encrypted uploads & folder browsing |
| **TeraBox** | Cloud Storage | Large cloud uploads & remote file management |
| **Cloudflare R2** | Object Storage | Fast multipart uploads with zero egress fees |
| **Amazon S3** | Object Storage | Works with AWS S3 and S3-compatible storage providers |
| **Storj** | Cloud Storage | Decentralized S3-compatible cloud storage |
| **FTP / FTPS** | Network Storage | Upload & browse standard FTP or secure FTPS servers |
| **Akamai NetStorage** | CDN Storage | Direct CDN asset uploads |
| **Cloudinary** | Media Hosting | Upload & organize images and videos |
| **Doodstream** | Video Hosting | Direct video upload, folder management & watch links |
| **Streamtape** | Video Hosting | Direct video upload, remote folders & embed links |
| **LuluStream** | Video Hosting | Direct & FTP video upload with remote file manager |
| **MixDrop** | Video Hosting | Direct video upload & folder organization |
| **VOE (voe.sx)** | Video Hosting | Direct video upload & remote file management |

---

## 🎬 Supported Video Sites

Just paste a video link into **Download Manager → Add Download** and pick your preferred quality:

### Mainstream Video & Social Sites

| Platform | Supported Links |
| :--- | :--- |
| **YouTube** | `youtube.com`, `youtu.be`, Shorts & embeds |
| **TikTok** | `tiktok.com`, `vm.tiktok.com`, `vt.tiktok.com` |
| **X / Twitter** | `x.com`, `twitter.com`, `t.co` |
| **Instagram** | `instagram.com` (Reels, Posts, TV), `instagr.am` |
| **Facebook** | `facebook.com`, `fb.watch`, `fb.com` |
| **Reddit** | `reddit.com`, `redd.it`, `v.redd.it` |
| **Vimeo** | `vimeo.com`, `player.vimeo.com` |
| **Dailymotion** | `dailymotion.com`, `dai.ly` |
| **Twitch** | `twitch.tv`, `clips.twitch.tv` |
| **Bilibili** | `bilibili.com`, `b23.tv` |
| **Rumble** | `rumble.com` |
| **Streamable** | `streamable.com` |
| **RedGifs** | `redgifs.com`, `gfycat.com` |
| **More Sites** | `imgur.com`, `vk.com`, `vkvideo.ru`, `ok.ru`, `kick.com`, `loom.com`, `bitchute.com`, `odysee.com` |

### Tube & 18+ Video Sites

| Platform | Supported Links |
| :--- | :--- |
| **Pornhub / Thumbzilla** | `pornhub.com`, `pornhub.org`, `pornhub.net`, `pornhubpremium.com`, `thumbzilla.com` (videos, shorties & playlists) |
| **XVideos** | `xvideos.com`, `xvideos.es`, `xvideos2.com`, `xvideos3.com`, `xv-ru.com` |
| **XNXX** | `xnxx.com`, `xnxx.tv`, `xnxx.es`, `xnxx2.com` |
| **xHamster** | `xhamster.com`, `xhamster.desi`, `xhamster.one`, `xhamster2.com`, `xhamster3.com`, `xhwebsite.com` |
| **SpankBang** | `spankbang.com`, `spankbang.party` |
| **RedTube / YouPorn / Tube8** | `redtube.com`, `redtube.net`, `youporn.com`, `youporngay.com`, `tube8.com`, `tube8.es`, `tube8.fr` |
| **Eporner** | `eporner.com` |
| **More Tube Sites** | `tnaflix.com`, `empflix.com`, `moviefap.com`, `motherless.com`, `beeg.com`, `txxx.com`, `upornia.com`, `hclips.com`, `vjav.com`, `hotmovs.com`, `drtuber.com`, `nuvid.com`, `sunporno.com`, `anysex.com`, `4tube.com`, `porntube.com` |

> **Direct Links Too:** Any direct file or stream link (`.mp4`, `.mkv`, `.webm`, `.m3u8`, `.mp3`, `.zip`, `.rar`, `.iso`, `.torrent`) works automatically at full multi-connection speed. If you have `yt-dlp` installed on your computer, Uploader Plus can also use it as a backup for extra sites.

---

## 📖 Quick Guides

### 1. Connect Your Cloud Accounts
1. Open **Host Manager** from the left sidebar.
2. Click **Add Account** and pick your cloud or video service.
3. For **Google Drive, OneDrive, Dropbox, or pCloud**, click the sign-in button to connect in your browser. For other services, paste your API key or login details and click **Save**.
4. You can add multiple accounts for the same provider and check remaining storage quota right on each card.

### 2. Copy Files or Sync Folders Between Clouds
- **Single file**: Open **Cloud Files**, right-click any file, choose **Copy** or **Cut**, open your destination cloud folder, and click **Paste**.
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
.\uploaderplus.exe public

# Or use a custom port (for example 9090) and start immediately
.\uploaderplus.exe public -p 9090 --run

# Turn off network access (switch back to this PC only)
.\uploaderplus.exe private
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

Requires **Go 1.21+** (Go 1.27 recommended). Prebuilt UI files are already included in `assets/dist/` (Node.js 20+ is only needed if you edit `assets/src/`).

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
