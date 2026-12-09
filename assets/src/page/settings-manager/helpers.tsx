// Pure formatting and metadata helpers for Settings Manager
import { Show, type JSX } from "solid-js";
import { Icons, type IconFn } from "@/components/Icons";

export interface SettingsTabDef {
  id: "HTTP" | "TORRENT" | "LIMITS" | "STORAGE" | "SYSTEM" | "SECURITY" | "DIAGNOSTICS";
  label: string;
  icon: IconFn;
  desc: string;
}

export const SETTINGS_TABS: SettingsTabDef[] = [
  {
    id: "HTTP",
    label: "HTTP Downloader",
    icon: Icons.globe,
    desc: "Multi-segment connection & chunk splitting engine",
  },
  {
    id: "TORRENT",
    label: "BitTorrent Engine",
    icon: Icons.magnet,
    desc: "P2P swarm, DHT, peer limits, and listening port",
  },
  {
    id: "LIMITS",
    label: "Speed & Limits",
    icon: Icons.zap,
    desc: "Bandwidth throttling & concurrent task limits",
  },
  {
    id: "STORAGE",
    label: "Storage & Paths",
    icon: Icons.folder,
    desc: "Download directory, disk allocation & post-processing",
  },
  {
    id: "SYSTEM",
    label: "System & Startup",
    icon: Icons.rocket,
    desc: "Launch automatically on PC boot / login & tray startup",
  },
  {
    id: "SECURITY",
    label: "Security & Account",
    icon: Icons.lock,
    desc: "Change login username, password, and active sessions",
  },
  {
    id: "DIAGNOSTICS",
    label: "Diagnostics & Raw",
    icon: Icons.wrench,
    desc: "System telemetry, connection test & raw TOML",
  },
];

export const formatBytes = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

export const formatSpeed = (bytesPerSec?: number): string => {
  if (!bytesPerSec || bytesPerSec <= 0) return "Unlimited";
  return `${formatBytes(bytesPerSec)}/s`;
};

export const SPEED_PRESETS: Array<{ label: string; value: number }> = [
  { label: "Unlimited", value: 0 },
  { label: "1 MB/s", value: 1024 * 1024 },
  { label: "5 MB/s", value: 5 * 1024 * 1024 },
  { label: "10 MB/s", value: 10 * 1024 * 1024 },
  { label: "25 MB/s", value: 25 * 1024 * 1024 },
  { label: "50 MB/s", value: 50 * 1024 * 1024 },
  { label: "100 MB/s", value: 100 * 1024 * 1024 },
];

export const POPULAR_TRACKERS: string[] = [
  "udp://tracker.opentrackr.org:1337/announce",
  "udp://open.stealth.si:80/announce",
  "udp://tracker.torrent.eu.org:451/announce",
  "udp://explodie.org:6969/announce",
  "udp://tracker.openbittorrent.com:6969/announce",
  "http://tracker.openbittorrent.com:80/announce",
  "udp://p4p.arenabg.com:1337/announce",
  "udp://movies.zsw.ca:6969/announce",
];

export interface SettingMetaProps {
  tomlKey?: string;
  def?: any;
  range?: string;
  note?: string;
}

/**
 * Reusable Setting Metadata Pill Component
 * Shows: TOML Key name, Default value, Allowed/Bounds range, and optional note.
 */
export function SettingMeta(props: SettingMetaProps): JSX.Element {
  return (
    <div class="flex flex-wrap items-center gap-1.5 mt-1.5 text-[10px] font-mono select-none">
      <Show when={props.tomlKey}>
        <span class="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/25 font-bold tracking-tight">
          {props.tomlKey}
        </span>
      </Show>
      <Show when={props.def !== undefined}>
        <span class="px-1.5 py-0.5 rounded bg-slate-800/90 text-slate-300 border border-slate-700/60 font-semibold">
          <span class="text-slate-500 font-sans">Default:</span> {props.def}
        </span>
      </Show>
      <Show when={props.range}>
        <span class="px-1.5 py-0.5 rounded bg-slate-800/90 text-slate-400 border border-slate-700/60 font-semibold">
          <span class="text-slate-500 font-sans">Allowed:</span> {props.range}
        </span>
      </Show>
      <Show when={props.note}>
        <span class="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-sans font-medium">
          {props.note}
        </span>
      </Show>
    </div>
  );
}

export const CONFIG_TOML_SPEC = `# ==============================================================================
# UPLOADER PLUS RUNTIME CONFIGURATION (config.toml)
# ==============================================================================

# ------------------------------------------------------------------------------
# Storage & General File Settings
# ------------------------------------------------------------------------------

# DownloadPath: Local directory where downloaded files and torrents are stored.
# - Relative paths (e.g. 'UploaderPlus') resolve inside your user Downloads folder.
# - Absolute paths (e.g. 'D:/Downloads') can also be used.
# Default: 'UploaderPlus' | Min: 1 character | Max: Valid OS directory path
DownloadPath = 'UploaderPlus'

# AutoCreateFolder: Automatically create an isolated subfolder for multi-file downloads.
# Default: false | Allowed: true | false
AutoCreateFolder = false

# DeleteAfterUpload: Automatically delete local file after AutoMotion completes host upload.
# Default: false | Allowed: true | false
DeleteAfterUpload = false

# AuthUsername: Username required to access the Web UI and API.
# Default: 'admin' | Min: 1 | Max: 64 characters
AuthUsername = 'admin'

# AuthPassword: Password required to access the Web UI and API.
# - Set plain password (e.g. 'admin') or rclone-obscured string.
# Default: 'admin' | Min: 1 | Max: 128 characters
AuthPassword = 'admin'

# ------------------------------------------------------------------------------
# General Server & Network Timeouts
# ------------------------------------------------------------------------------

# Timeout: General HTTP request, dial, and API client timeout in seconds.
# Default: 30 | Min: 5 | Max: 300
Timeout = 30

# ChunkSize: Multipart upload slice buffer size in bytes for cloud hosts (Google Drive, S3, R2, OneDrive).
# Default: 33554432 (32 MB) | Min: 5242880 (5 MB, S3 minimum part) | Max: 104857600 (100 MB)
ChunkSize = 33554432

# Retry: Maximum retry attempts for failed downloads or chunk timeouts before failing.
# Default: 5 | Min: 1 | Max: 20
Retry = 5

# IdleConnTimeout: Maximum idle keep-alive duration in seconds for HTTP connection pool.
# Default: 90 | Min: 10 | Max: 600
IdleConnTimeout = 90

# ResponseHeaderTimeout: Maximum seconds to wait for remote server response headers.
# Default: 15 | Min: 2 | Max: 120
ResponseHeaderTimeout = 15

# ------------------------------------------------------------------------------
# Concurrency & Bandwidth Limits
# ------------------------------------------------------------------------------

# MaxActiveDownloads: Maximum concurrent active download tasks. Additional tasks wait in QUEUED state.
# Default: 5 | Min: 1 | Max: 50
MaxActiveDownloads = 5

# MaxActiveUploads: Maximum concurrent host uploads in AutoMotion and manual upload queues.
# Default: 5 | Min: 1 | Max: 30
MaxActiveUploads = 5

# GlobalDownloadLimit: Global download bandwidth limit in bytes/sec across all tasks.
# Default: 0 (unlimited) | Min: 0 (unlimited) | Example: 10485760 (10 MB/s)
GlobalDownloadLimit = 0

# GlobalUploadLimit: Global upload bandwidth limit in bytes/sec across all host uploads.
# Default: 0 (unlimited) | Min: 0 (unlimited) | Example: 5242880 (5 MB/s)
GlobalUploadLimit = 0

# ------------------------------------------------------------------------------
# HTTP Multi-Connection Segmented Download Engine
# ------------------------------------------------------------------------------

# DefaultConnections: Number of parallel TCP byte-range connection workers per download task.
# - Higher values increase speed on throttled servers; lower values save CPU and network sockets.
# Default: 8 | Min: 1 | Max: 32
DefaultConnections = 4

# MaxSegments: Maximum ceiling of dynamic split chunks allowed for any single download task.
# Default: 32 | Min: 1 | Max: 64
MaxSegments = 8

# EnableDynamicSplitting: Work-stealing chunk algorithm; fast workers split slow chunks in half.
# Default: true | Allowed: true | false
EnableDynamicSplitting = true

# MinSplitSizeMB: Minimum remaining chunk size in Megabytes required before it can be split.
# Default: 1 | Min: 1 | Max: 10
MinSplitSizeMB = 1

# ChunkBufferSizeKB: In-memory stream read buffer size in Kilobytes per worker (pooled via sync.Pool).
# Default: 64 | Min: 16 | Max: 512
ChunkBufferSizeKB = 64

# UserAgent: Custom HTTP User-Agent header sent during inspection and downloads.
# Default: 'UploaderPlus/2.0' | Min: 1 character | Max: Valid HTTP header string
UserAgent = 'UploaderPlus/2.0'

# ------------------------------------------------------------------------------
# BitTorrent Engine Settings
# ------------------------------------------------------------------------------

# TorrentPort: Listening TCP/UDP port for incoming BitTorrent peer connections.
# - Set to 0 for random dynamic port assignment.
# Default: 0 (dynamic) | Min: 0 | Max: 65535
TorrentPort = 0

# EnableDHT: Distributed Hash Table (Mainline DHT) for trackerless peer discovery.
# - Set to false if you want to reduce background UDP socket wakeups when not downloading torrents.
# Default: true | Allowed: true | false
EnableDHT = true

# EnableUTP: Micro Transport Protocol (uTP) over UDP.
# - Set to false (recommended) to disable go-libutp CGO timers and run pure TCP BitTorrent connections.
# Default: false | Allowed: true | false
EnableUTP = true

# EnablePEX: Peer Exchange (PEX) for discovering swarm peers directly from connected peers.
# Default: true | Allowed: true | false
EnablePEX = true

# EnableUPnP: Universal Plug and Play automatic router port-forwarding for incoming peers.
# Default: true | Allowed: true | false
EnableUPnP = true

# MaxPeersPerTorrent: Maximum connected peers per active torrent task in the client swarm.
# Default: 80 | Min: 20 | Max: 300
MaxPeersPerTorrent = 80

# AllowSeeding: Continue uploading blocks to the swarm after a torrent reaches 100% completion.
# Default: true | Allowed: true | false
AllowSeeding = false

# CustomTrackers: Extra newline-separated tracker URLs to append to all torrent downloads.
# Default: '' (empty string) | Allowed: Valid tracker URL list
CustomTrackers = ''
`;
