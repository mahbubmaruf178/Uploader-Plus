// Global domain TypeScript definitions for Uploader Plus SolidJS SPA.

declare global {
  interface Window {
    __UP_AUTH_REQUIRED__?: boolean;
    __UP_AUTHENTICATED__?: boolean;
    __UP_SESSION_TOKEN__?: string;
    __UP_SERVER_HOST__?: string;
    __UP_SERVER_PORT__?: number;
    __UP_BOOTSTRAP__?: Record<string, any>;
    __UPLOADER_CLIPBOARD__?: Record<string, any> | null;
  }
}

export interface WSResponse<T = any> {
  status?: "ok" | "error" | string;
  message?: string;
  error?: string;
  data?: T;
  [key: string]: any;
}

export interface WSGroupRouter {
  on(subEvent: string, handler: (data: any) => void): void;
  off(subEvent: string, handler?: (data: any) => void): void;
  listen(subEvent: string, handler: (data: any) => void): () => void;
  send(subEvent: string, data?: any): void;
  get<T = any>(subEvent: string, data?: any): Promise<WSResponse<T>>;
}

export type ThemeMode = "dark" | "light";

export interface DialogItem {
  id: number;
  type: "alert" | "confirm" | "prompt";
  variant: "info" | "success" | "warning" | "error" | "danger";
  title: string;
  message: string;
  placeholder: string;
  defaultValue: string;
  confirmText: string;
  cancelText: string;
  resolve: (value: any) => void;
}

export interface TelemetrySnapshot {
  downloadSpeed: number;
  uploadSpeed: number;
  diskFreeBytes: number;
  diskTotalBytes: number;
  diskUsedPercent: number;
  cpuPercent: number;
  ramUsedBytes: number;
  ramTotalBytes: number;
  ramFreeBytes: number;
  ramUsedPercent: number;
  downloadDir: string;
  timestamp: number;
}

export interface DownloadTask {
  id: string;
  name?: string;
  filename?: string;
  url?: string;
  type?: "http" | "torrent" | "hls" | string;
  engine?: string;
  status: string;
  category?: string;
  save_path?: string;
  file_path?: string;
  total_size?: number;
  downloaded?: number;
  progress?: number;
  speed?: number;
  upload_speed?: number;
  eta?: number;
  error?: string;
  peers?: number;
  seeds?: number;
  info_hash?: string;
  segments?: Array<Record<string, any>>;
  files?: Array<Record<string, any>>;
  delete_after_upload?: boolean;
  speed_limit?: number;
  headers?: Record<string, string>;
  created_at?: number | string;
  createdAt?: number | string;
  updated_at?: number | string;
  completed_at?: number | string;
  [key: string]: any;
}

export interface UploadTask {
  id: string;
  name?: string;
  filename?: string;
  file_name?: string;
  file_path?: string;
  filePath?: string;
  local_path?: string;
  host?: string;
  hostname?: string;
  account_title?: string;
  accountTitle?: string;
  folder_id?: string;
  folderId?: string;
  folder_name?: string;
  folderName?: string;
  srcHostname?: string;
  srcTitle?: string;
  srcFolderName?: string;
  status: string;
  total_size?: number;
  total?: number;
  size?: number;
  uploaded?: number;
  bytes_sent?: number;
  progress?: number;
  percent?: number;
  speed?: number;
  eta?: number | null;
  error?: string;
  result_url?: string;
  embed_url?: string;
  file_code?: string;
  source?: string;
  delete_after_upload?: boolean;
  created_at?: number | string;
  createdAt?: number | string;
  updated_at?: number | string;
  completed_at?: number | string;
  [key: string]: any;
}

export interface AutoMotionTarget {
  id?: string;
  enabled: boolean;
  host: string;
  account_title: string;
  folder_id?: string;
  extensions?: string[];
  rotate_accounts?: boolean;
  fallback_host?: string;
  fallback_account_title?: string;
  fallback_folder_id?: string;
  delete_after_upload?: boolean;
  [key: string]: any;
}

export interface AutoMotionConfig {
  enabled?: boolean;
  delete_after_upload?: boolean;
  watch_dir?: string;
  targets: AutoMotionTarget[];
  [key: string]: any;
}

export interface HostAccount {
  title: string;
  api_key?: string;
  username?: string;
  pass?: string;
  email?: string;
  token?: string;
  refresh_token?: string;
  client_id?: string;
  client_secret?: string;
  access_key?: string;
  secret_key?: string;
  bucket?: string;
  endpoint?: string;
  region?: string;
  host?: string;
  port?: number | string;
  cookie?: string;
  [key: string]: any;
}

export interface HostServiceConfig {
  upload_url?: string;
  upload?: HostAccount[];
  [key: string]: any;
}

export interface FileEntry {
  name: string;
  path?: string;
  full_path?: string;
  is_dir?: boolean;
  isDir?: boolean;
  type?: string;
  size?: number;
  mod_time?: string | number;
  modified?: string | number;
  ext?: string;
  file_code?: string;
  id?: string;
  fld_id?: string;
  url?: string;
  link?: string;
  embed_url?: string;
  views?: number;
  [key: string]: any;
}

export interface NotificationItem {
  id: string | number;
  level?: string;
  severity?: string;
  component?: string;
  action?: string;
  title?: string;
  message?: string;
  details?: any;
  read?: boolean;
  is_read?: boolean;
  created_at?: string | number;
  timestamp?: string | number;
  [key: string]: any;
}

export interface AppSettings {
  ServerHost?: string;
  ServerPort?: number;
  DownloadPath?: string;
  AutoCreateFolder?: boolean;
  DeleteAfterUpload?: boolean;
  DuplicateUploadAction?: "ask" | "skip" | "upload";
  Timeout?: number;
  ChunkSize?: number;
  Retry?: number;
  IdleConnTimeout?: number;
  ResponseHeaderTimeout?: number;
  MaxActiveDownloads?: number;
  MaxActiveUploads?: number;
  GlobalDownloadLimit?: number;
  GlobalUploadLimit?: number;
  DefaultConnections?: number;
  MaxSegments?: number;
  EnableDynamicSplitting?: boolean;
  MinSplitSizeMB?: number;
  ChunkBufferSizeKB?: number;
  UserAgent?: string;
  EnableBitTorrent?: boolean;
  TorrentPort?: number;
  EnableDHT?: boolean;
  EnableUTP?: boolean;
  EnablePEX?: boolean;
  EnableUPnP?: boolean;
  MaxPeersPerTorrent?: number;
  AllowSeeding?: boolean;
  CustomTrackers?: string;
  [key: string]: any;
}

export interface ClientErrorRecord {
  id: number;
  boundary: string;
  route: string;
  message: string;
  stack?: string;
  component_stack?: string;
  user_agent?: string;
  report_path?: string;
  created_at?: string | number;
  [key: string]: any;
}

export interface UpdateInfo {
  current_version?: string;
  latest_version?: string;
  update_available?: boolean;
  release_url?: string;
  release_notes?: string;
  asset_name?: string;
  asset_size?: number;
  checked_at?: string;
  error?: string;
  [key: string]: any;
}

export interface AutostartStatus {
  enabled: boolean;
  supported?: boolean;
  platform?: string;
  method?: string;
  mode?: string;
  minimized?: boolean;
  host?: string;
  port?: number;
  command?: string;
  location?: string;
  detail?: string;
  [key: string]: any;
}
