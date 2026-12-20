/// <reference types="vite/client" />
import type { DesktopAppSettings, FileKind, MountedFolder, StudyPack } from './types';

export interface ElectronLlmRequest {
  targetUrl: string;
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: unknown;
}

export interface ElectronLlmResponse {
  ok: boolean;
  status: number;
  contentType: string;
  bodyText: string;
}

export interface ElectronStreamHead {
  requestId: string;
  ok: boolean;
  status: number;
  contentType: string;
}

export interface ElectronStreamHandlers {
  onHead?: (head: ElectronStreamHead) => void;
  onChunk?: (chunk: Uint8Array) => void;
  onEnd?: (info: { requestId: string; aborted?: boolean }) => void;
  onError?: (message: string) => void;
}

export interface DiskEntryMeta {
  id: string;
  name: string;
  relativePath: string;
  folderPath: string;
  diskPath: string;
  size: number;
  mtimeMs: number;
  kind: FileKind;
  supported: boolean;
}

export interface FolderChangedPayload {
  folderId: string;
  diskPath: string;
  missing: boolean;
  entries: DiskEntryMeta[];
  addedPaths: string[];
  modifiedPaths: string[];
  removedPaths: string[];
}

export interface DesktopAppInfo {
  appVersion: string;
  appName: string;
  electronVersion: string;
  chromeVersion: string;
  nodeVersion: string;
  platform: string;
  arch: string;
  userDataDir: string;
  dataDir: string;
  logsDir: string;
  packsSizeBytes: number;
  safeStorageAvailable: boolean;
}

export interface UpdateCheckResult {
  ok: boolean;
  configured: boolean;
  currentVersion: string;
  latestVersion?: string;
  hasUpdate?: boolean;
  downloadUrl?: string;
  notes?: string;
  message: string;
}

export interface StudyForgeElectronBridge {
  isElectron: boolean;
  platform: string;
  requestLlm: (req: ElectronLlmRequest) => Promise<ElectronLlmResponse>;
  startStreamLlm: (
    req: ElectronLlmRequest & { requestId: string },
    handlers: ElectronStreamHandlers
  ) => () => void;
  abortStreamLlm: (requestId: string) => void;

  getDesktopSettings: () => Promise<DesktopAppSettings>;
  saveDesktopSettings: (settings: DesktopAppSettings) => Promise<DesktopAppSettings>;
  getEncryptedApiKey: () => Promise<{ apiKey: string; encrypted: boolean }>;
  saveEncryptedApiKey: (apiKey: string) => Promise<{ ok: boolean; encrypted: boolean }>;

  loadStudyPacks: () => Promise<StudyPack[] | null>;
  saveStudyPacks: (packs: StudyPack[]) => Promise<{ ok: boolean; sizeBytes?: number }>;
  loadMountedFolders: () => Promise<Array<{ id: string; name: string; diskPath: string; mountedAt: number }>>;
  saveMountedFolders: (folders: MountedFolder[]) => Promise<{ ok: boolean }>;

  pickDiskFolder: () => Promise<{
    canceled: boolean;
    folder?: {
      id: string;
      name: string;
      diskPath: string;
      mountedAt: number;
      entries: DiskEntryMeta[];
    };
  }>;
  scanDiskFolder: (args: { folderId: string; diskPath: string; watch?: boolean }) => Promise<{
    missing: boolean;
    name?: string;
    entries: DiskEntryMeta[];
  }>;
  unwatchDiskFolder: (folderId: string) => Promise<{ ok: boolean }>;
  readDiskFile: (diskPath: string) => Promise<{
    bytes: Uint8Array;
    size: number;
    mtimeMs: number;
    name: string;
  }>;
  statDiskFiles: (
    paths: string[]
  ) => Promise<Record<string, { exists: boolean; size?: number; mtimeMs?: number }>>;
  onFolderChanged: (cb: (payload: FolderChangedPayload) => void) => () => void;

  saveFileDialog: (args: {
    defaultName: string;
    content: string;
    filters?: Array<{ name: string; extensions: string[] }>;
  }) => Promise<{ canceled: boolean; filePath?: string }>;
  exportPdfDialog: (args: { defaultName: string }) => Promise<{ canceled: boolean; filePath?: string }>;
  getAppInfo: () => Promise<DesktopAppInfo>;
  openPath: (args: { kind: 'data' | 'logs' | 'userData' | 'custom'; customPath?: string }) => Promise<{
    ok: boolean;
    error: string;
  }>;
  openDiskFileNative: (diskPath: string) => Promise<{
    ok: boolean;
    mode: 'wps' | 'system' | 'none';
    message: string;
  }>;
  ocrImageBuffer: (args: { bytes: Uint8Array; ext?: string }) => Promise<{
    ok: boolean;
    text: string;
    language?: string;
    error?: string;
  }>;
  checkUpdates: (repoOrUrl: string) => Promise<UpdateCheckResult>;
  setBusyState: (busy: boolean) => void;
  onOpenSettings: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    studyForgeElectron?: StudyForgeElectronBridge;
  }
}
