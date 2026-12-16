export interface UploadModalProps {
  hostname: string;
  accountTitle?: string;
  currentFolderID?: string;
  onClose: () => void;
  onComplete?: () => void;
}

export interface LocalFileEntry {
  path: string;
  name: string;
  size: number;
}

export interface UploadProgressState {
  percent: number;
  uploaded: number;
  total: number;
  speed: number;
}
