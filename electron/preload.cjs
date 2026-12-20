const { contextBridge, ipcRenderer } = require('electron');

const streamListeners = new Map();
const folderChangeListeners = new Set();
const openSettingsListeners = new Set();

ipcRenderer.on('studyforge:llm-stream-head', (_event, data) => {
  streamListeners.get(data?.requestId)?.onHead?.(data);
});

ipcRenderer.on('studyforge:llm-stream-chunk', (_event, data) => {
  streamListeners.get(data?.requestId)?.onChunk?.(data.chunk);
});

ipcRenderer.on('studyforge:llm-stream-end', (_event, data) => {
  const entry = streamListeners.get(data?.requestId);
  if (entry) {
    streamListeners.delete(data.requestId);
    entry.onEnd?.(data);
  }
});

ipcRenderer.on('studyforge:llm-stream-error', (_event, data) => {
  const entry = streamListeners.get(data?.requestId);
  if (entry) {
    streamListeners.delete(data.requestId);
    entry.onError?.(data?.message || '流式请求失败');
  }
});

ipcRenderer.on('studyforge:folder-changed', (_event, payload) => {
  for (const cb of folderChangeListeners) {
    try {
      cb(payload);
    } catch {
      // ignore listener error
    }
  }
});

ipcRenderer.on('studyforge:open-settings', () => {
  for (const cb of openSettingsListeners) {
    try {
      cb();
    } catch {
      // ignore listener error
    }
  }
});

contextBridge.exposeInMainWorld('studyForgeElectron', {
  isElectron: true,
  platform: process.platform,
  requestLlm: (req) => ipcRenderer.invoke('studyforge:llm-request', req),
  startStreamLlm: (req, handlers) => {
    const requestId = req.requestId;
    streamListeners.set(requestId, handlers);
    ipcRenderer.send('studyforge:llm-start-stream', req);
    return () => {
      streamListeners.delete(requestId);
      ipcRenderer.send('studyforge:llm-abort-stream', requestId);
    };
  },
  abortStreamLlm: (requestId) => {
    streamListeners.delete(requestId);
    ipcRenderer.send('studyforge:llm-abort-stream', requestId);
  },

  // Desktop Settings & safeStorage API Key
  getDesktopSettings: () => ipcRenderer.invoke('studyforge:get-desktop-settings'),
  saveDesktopSettings: (settings) => ipcRenderer.invoke('studyforge:save-desktop-settings', settings),
  getEncryptedApiKey: () => ipcRenderer.invoke('studyforge:get-encrypted-api-key'),
  saveEncryptedApiKey: (apiKey) => ipcRenderer.invoke('studyforge:save-encrypted-api-key', apiKey),

  // Native file persistence
  loadStudyPacks: () => ipcRenderer.invoke('studyforge:load-study-packs'),
  saveStudyPacks: (packs) => ipcRenderer.invoke('studyforge:save-study-packs', packs),
  loadMountedFolders: () => ipcRenderer.invoke('studyforge:load-mounted-folders'),
  saveMountedFolders: (folders) => ipcRenderer.invoke('studyforge:save-mounted-folders', folders),

  // Real disk folder picker, scanner, reader & fs.watch
  pickDiskFolder: () => ipcRenderer.invoke('studyforge:pick-disk-folder'),
  scanDiskFolder: (args) => ipcRenderer.invoke('studyforge:scan-disk-folder', args),
  unwatchDiskFolder: (folderId) => ipcRenderer.invoke('studyforge:unwatch-disk-folder', folderId),
  readDiskFile: (diskPath) => ipcRenderer.invoke('studyforge:read-disk-file', diskPath),
  statDiskFiles: (paths) => ipcRenderer.invoke('studyforge:stat-disk-files', paths),
  onFolderChanged: (cb) => {
    folderChangeListeners.add(cb);
    return () => folderChangeListeners.delete(cb);
  },

  // Native export, info, updates & lifecycle
  saveFileDialog: (args) => ipcRenderer.invoke('studyforge:save-file-dialog', args),
  exportPdfDialog: (args) => ipcRenderer.invoke('studyforge:export-pdf-dialog', args),
  getAppInfo: () => ipcRenderer.invoke('studyforge:get-app-info'),
  openPath: (args) => ipcRenderer.invoke('studyforge:open-path', args),
  openDiskFileNative: (diskPath) => ipcRenderer.invoke('studyforge:open-disk-file', diskPath),
  ocrImageBuffer: (args) => ipcRenderer.invoke('studyforge:ocr-image', args),
  checkUpdates: (repoOrUrl) => ipcRenderer.invoke('studyforge:check-updates', repoOrUrl),
  setBusyState: (busy) => ipcRenderer.send('studyforge:set-busy-state', busy),
  onOpenSettings: (cb) => {
    openSettingsListeners.add(cb);
    return () => openSettingsListeners.delete(cb);
  },
});
