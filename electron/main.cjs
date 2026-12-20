const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  net,
  safeStorage,
  screen,
  session,
  shell,
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execFile, spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');

app.setName('StudyForge');

const DATA_DIR = () => path.join(app.getPath('userData'), 'data');
const LOGS_DIR = () => path.join(app.getPath('userData'), 'logs');
const PACKS_FILE = () => path.join(DATA_DIR(), 'study-packs.json');
const FOLDERS_FILE = () => path.join(DATA_DIR(), 'mounted-folders.json');
const SETTINGS_FILE = () => path.join(DATA_DIR(), 'desktop-settings.json');
const SECRETS_FILE = () => path.join(DATA_DIR(), 'secrets.json');
const WINDOW_STATE_FILE = () => path.join(DATA_DIR(), 'window-state.json');

const DEFAULT_DESKTOP_SETTINGS = {
  proxyMode: 'system',
  customProxyUrl: '',
  requestTimeoutSec: 120,
  autoWatchFolders: true,
  autoSyncUpdatedFiles: false,
  confirmOnCloseWhileBusy: true,
  updateRepoOrManifestUrl: 'haomingtang787-ai/StudyForge',
};

const IGNORED_NAMES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
const LEGACY_BINARY_EXTS = new Set(['doc', 'ppt', 'xls', 'wps', 'rtf', 'zip', 'rar', '7z', 'exe', 'bin']);
const SUPPORTED_EXTS = new Set([
  'pdf',
  'docx',
  'pptx',
  'md',
  'markdown',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'bmp',
  'txt',
  'csv',
  'json',
  'tex',
  'html',
  'htm',
  'xml',
  'yaml',
  'yml',
  'py',
  'js',
  'ts',
  'java',
  'c',
  'cpp',
  'h',
  'sql',
  'sh',
]);

/** @type {BrowserWindow | null} */
let mainWindow = null;
let isRendererBusy = false;

/** @type {Map<string, AbortController>} */
const activeStreams = new Map();

/** @type {Map<string, { watcher: fs.FSWatcher; diskPath: string; entriesMap: Map<string, { size: number; mtimeMs: number }>; timer: NodeJS.Timeout | null }>} */
const activeWatchers = new Map();

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function writeLog(level, message, err) {
  try {
    ensureDir(LOGS_DIR());
    const logPath = path.join(LOGS_DIR(), 'main.log');
    if (fs.existsSync(logPath) && fs.statSync(logPath).size > 2 * 1024 * 1024) {
      const oldPath = path.join(LOGS_DIR(), 'main.old.log');
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      fs.renameSync(logPath, oldPath);
    }
    const detail = err ? ` | ${err.stack || err.message || String(err)}` : '';
    const line = `[${new Date().toISOString()}] [${level}] ${message}${detail}\n`;
    fs.appendFileSync(logPath, line, 'utf8');
  } catch {
    // non-fatal logging failure
  }
}

process.on('uncaughtException', (err) => {
  writeLog('ERROR', 'uncaughtException', err);
});
process.on('unhandledRejection', (reason) => {
  writeLog('ERROR', 'unhandledRejection', reason);
});

function atomicWriteJson(filePath, data, keepBackup = false) {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.tmp`;
  const json = JSON.stringify(data);
  fs.writeFileSync(tmpPath, json, 'utf8');
  if (keepBackup && fs.existsSync(filePath)) {
    const bakPath = `${filePath}.bak`;
    try {
      fs.copyFileSync(filePath, bakPath);
    } catch {
      // ignore backup error
    }
  }
  fs.renameSync(tmpPath, filePath);
}

function readJsonSafe(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    writeLog('WARN', `Failed to read JSON ${filePath}`, err);
    return fallback;
  }
}

function readDesktopSettings() {
  const saved = readJsonSafe(SETTINGS_FILE(), {});
  const merged = {
    ...DEFAULT_DESKTOP_SETTINGS,
    ...(saved && typeof saved === 'object' ? saved : {}),
  };
  if (!String(merged.updateRepoOrManifestUrl || '').trim()) {
    merged.updateRepoOrManifestUrl = DEFAULT_DESKTOP_SETTINGS.updateRepoOrManifestUrl;
  }
  return merged;
}

async function applyProxySettings(settings) {
  try {
    const s = session.defaultSession;
    if (!s) return;
    if (settings.proxyMode === 'direct') {
      await s.setProxy({ mode: 'direct' });
    } else if (settings.proxyMode === 'custom' && settings.customProxyUrl.trim()) {
      await s.setProxy({ proxyRules: settings.customProxyUrl.trim() });
    } else {
      await s.setProxy({ mode: 'system' });
    }
  } catch (err) {
    writeLog('WARN', 'applyProxySettings failed', err);
  }
}

function detectFileKindLocal(fileName) {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (LEGACY_BINARY_EXTS.has(ext)) return 'other';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'docx') return 'docx';
  if (ext === 'pptx') return 'pptx';
  if (ext === 'md' || ext === 'markdown') return 'markdown';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) return 'image';
  if (SUPPORTED_EXTS.has(ext)) return 'text';
  return 'other';
}

function isIgnoredEntry(name, relativePath) {
  if (IGNORED_NAMES.has(name)) return true;
  if (name.startsWith('~$') || name.startsWith('._')) return true;
  if (
    relativePath
      .split('/')
      .some((seg) => seg.startsWith('.') || seg === '__MACOSX' || seg === 'node_modules')
  ) {
    return true;
  }
  return false;
}

function scanDirectoryEntries(rootDiskPath) {
  const rootName = path.basename(rootDiskPath) || rootDiskPath;
  const entries = [];

  function walk(currentDir, relPrefix) {
    let dirItems;
    try {
      dirItems = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const item of dirItems) {
      if (item.name.startsWith('.') || item.name === '__MACOSX' || item.name === 'node_modules') {
        continue;
      }
      const fullPath = path.join(currentDir, item.name);
      const relPath = relPrefix ? `${relPrefix}/${item.name}` : `${rootName}/${item.name}`;

      if (item.isDirectory()) {
        walk(fullPath, relPath);
        continue;
      }
      if (!item.isFile()) continue;
      if (isIgnoredEntry(item.name, relPath)) continue;

      let stat;
      try {
        stat = fs.statSync(fullPath);
      } catch {
        continue;
      }

      const kind = detectFileKindLocal(item.name);
      const supported = kind !== 'other';
      const segs = relPath.split('/');
      const folderPath = segs.length > 1 ? segs.slice(0, -1).join('/') : rootName;

      entries.push({
        id: `entry_${relPath}`,
        name: item.name,
        relativePath: relPath,
        folderPath,
        diskPath: fullPath,
        size: stat.size,
        mtimeMs: Math.round(stat.mtimeMs),
        kind,
        supported,
      });
    }
  }

  walk(rootDiskPath, '');
  entries.sort((a, b) => a.relativePath.localeCompare(b.relativePath, 'zh-CN', { numeric: true }));
  return { rootName, entries };
}

function buildEntrySnapshotMap(entries) {
  const map = new Map();
  for (const e of entries) {
    map.set(e.relativePath, { size: e.size, mtimeMs: e.mtimeMs || 0 });
  }
  return map;
}

function stopFolderWatcher(folderId) {
  const existing = activeWatchers.get(folderId);
  if (!existing) return;
  if (existing.timer) clearTimeout(existing.timer);
  try {
    existing.watcher.close();
  } catch {
    // ignore
  }
  activeWatchers.delete(folderId);
}

function startFolderWatcher(folderId, diskPath) {
  stopFolderWatcher(folderId);
  if (!diskPath || !fs.existsSync(diskPath)) return { ok: false, missing: true };

  const initial = scanDirectoryEntries(diskPath);
  const state = {
    watcher: null,
    diskPath,
    entriesMap: buildEntrySnapshotMap(initial.entries),
    timer: null,
  };

  const emitRefresh = () => {
    if (!fs.existsSync(diskPath)) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('studyforge:folder-changed', {
          folderId,
          diskPath,
          missing: true,
          entries: [],
          addedPaths: [],
          modifiedPaths: [],
          removedPaths: [],
        });
      }
      stopFolderWatcher(folderId);
      return;
    }

    const latest = scanDirectoryEntries(diskPath);
    const nextMap = buildEntrySnapshotMap(latest.entries);
    const addedPaths = [];
    const modifiedPaths = [];
    const removedPaths = [];

    for (const [rel, meta] of nextMap.entries()) {
      const prev = state.entriesMap.get(rel);
      if (!prev) {
        addedPaths.push(rel);
      } else if (prev.size !== meta.size || Math.abs(prev.mtimeMs - meta.mtimeMs) > 20) {
        modifiedPaths.push(rel);
      }
    }
    for (const rel of state.entriesMap.keys()) {
      if (!nextMap.has(rel)) {
        removedPaths.push(rel);
      }
    }

    state.entriesMap = nextMap;
    if (addedPaths.length === 0 && modifiedPaths.length === 0 && removedPaths.length === 0) {
      return;
    }

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('studyforge:folder-changed', {
        folderId,
        diskPath,
        missing: false,
        entries: latest.entries,
        addedPaths,
        modifiedPaths,
        removedPaths,
      });
    }
  };

  try {
    state.watcher = fs.watch(diskPath, { recursive: true }, (_eventType, filename) => {
      if (filename) {
        const base = path.basename(String(filename));
        if (IGNORED_NAMES.has(base) || base.startsWith('~$') || base.startsWith('._')) {
          return;
        }
      }
      if (state.timer) clearTimeout(state.timer);
      state.timer = setTimeout(emitRefresh, 450);
    });
    state.watcher.on('error', (err) => {
      writeLog('WARN', `Folder watcher error on ${diskPath}`, err);
    });
    activeWatchers.set(folderId, state);
    return { ok: true, missing: false };
  } catch (err) {
    writeLog('WARN', `Cannot watch directory ${diskPath}`, err);
    return { ok: false, missing: false };
  }
}

function sanitizeHeaders(rawHeaders) {
  const out = {};
  if (!rawHeaders || typeof rawHeaders !== 'object') return out;
  const blocked = new Set(['host', 'content-length', 'connection', 'origin', 'referer']);
  for (const [k, v] of Object.entries(rawHeaders)) {
    if (typeof v !== 'string') continue;
    if (blocked.has(k.toLowerCase())) continue;
    out[k] = v;
  }
  return out;
}

function validateHttpUrl(targetUrl) {
  let parsed;
  try {
    parsed = new URL(String(targetUrl || '').trim());
  } catch {
    throw new Error('无效的 API 目标地址');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('仅允许 http/https 协议的目标地址');
  }
  return parsed.toString();
}

function compareSemver(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function setupIpcHandlers() {
  // 1. LLM non-streaming via Electron net.fetch (inherits OS proxy & bypasses CORS)
  ipcMain.handle('studyforge:llm-request', async (_event, req) => {
    const settings = readDesktopSettings();
    const timeoutMs = Math.max(15000, (Number(settings.requestTimeoutSec) || 120) * 1000);
    const url = validateHttpUrl(req?.targetUrl);
    const method = req?.method === 'GET' ? 'GET' : 'POST';
    const headers = sanitizeHeaders(req?.headers);
    if (method === 'POST' && !headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = 'application/json';
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const upstreamRes = await net.fetch(url, {
        method,
        headers,
        body: method === 'POST' && req?.body !== undefined ? JSON.stringify(req.body) : undefined,
        signal: controller.signal,
      });

      const bodyText = await upstreamRes.text();
      return {
        ok: upstreamRes.ok,
        status: upstreamRes.status,
        contentType: upstreamRes.headers.get('content-type') || 'application/json',
        bodyText,
      };
    } catch (err) {
      if (controller.signal.aborted) {
        throw new Error(`请求超时（超过 ${Math.round(timeoutMs / 1000)} 秒），可在「设置中心 → 网络」调整超时或检查代理`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  });

  // 2. LLM streaming via Electron net.fetch
  ipcMain.on('studyforge:llm-start-stream', async (event, req) => {
    const requestId = String(req?.requestId || '');
    if (!requestId) return;

    const settings = readDesktopSettings();
    const timeoutMs = Math.max(15000, (Number(settings.requestTimeoutSec) || 120) * 1000);
    const controller = new AbortController();
    activeStreams.set(requestId, controller);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const safeSend = (channel, payload) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send(channel, payload);
      }
    };

    try {
      const url = validateHttpUrl(req?.targetUrl);
      const headers = sanitizeHeaders(req?.headers);
      if (!headers['Content-Type'] && !headers['content-type']) {
        headers['Content-Type'] = 'application/json';
      }

      const upstreamRes = await net.fetch(url, {
        method: 'POST',
        headers,
        body: req?.body !== undefined ? JSON.stringify(req.body) : undefined,
        signal: controller.signal,
      });

      const contentType = upstreamRes.headers.get('content-type') || 'application/octet-stream';
      safeSend('studyforge:llm-stream-head', {
        requestId,
        ok: upstreamRes.ok,
        status: upstreamRes.status,
        contentType,
      });

      if (!upstreamRes.body) {
        safeSend('studyforge:llm-stream-end', { requestId });
        return;
      }

      const reader = upstreamRes.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          safeSend('studyforge:llm-stream-chunk', { requestId, chunk: value });
        }
      }
      safeSend('studyforge:llm-stream-end', { requestId });
    } catch (err) {
      if (controller.signal.aborted && !timedOut) {
        safeSend('studyforge:llm-stream-end', { requestId, aborted: true });
      } else {
        safeSend('studyforge:llm-stream-error', {
          requestId,
          message: timedOut
            ? `请求超时（超过 ${Math.round(timeoutMs / 1000)} 秒）`
            : err?.message || '桌面端请求上游模型失败',
        });
      }
    } finally {
      clearTimeout(timer);
      activeStreams.delete(requestId);
    }
  });

  ipcMain.on('studyforge:llm-abort-stream', (_event, requestId) => {
    const id = String(requestId || '');
    const ctrl = activeStreams.get(id);
    if (ctrl) {
      ctrl.abort();
      activeStreams.delete(id);
    }
  });

  // 3. Desktop Settings & Encrypted API Key (safeStorage)
  ipcMain.handle('studyforge:get-desktop-settings', () => readDesktopSettings());

  ipcMain.handle('studyforge:save-desktop-settings', async (_event, nextSettings) => {
    const merged = {
      ...DEFAULT_DESKTOP_SETTINGS,
      ...(nextSettings && typeof nextSettings === 'object' ? nextSettings : {}),
    };
    atomicWriteJson(SETTINGS_FILE(), merged, false);
    await applyProxySettings(merged);
    if (!merged.autoWatchFolders) {
      for (const id of Array.from(activeWatchers.keys())) {
        stopFolderWatcher(id);
      }
    }
    return merged;
  });

  ipcMain.handle('studyforge:get-encrypted-api-key', () => {
    const secrets = readJsonSafe(SECRETS_FILE(), null);
    if (!secrets || !secrets.apiKeyEncrypted) return { apiKey: '', encrypted: false };
    try {
      if (secrets.mode === 'safeStorage' && safeStorage.isEncryptionAvailable()) {
        const dec = safeStorage.decryptString(Buffer.from(secrets.apiKeyEncrypted, 'base64'));
        return { apiKey: dec, encrypted: true };
      }
      if (secrets.mode === 'plain') {
        return { apiKey: Buffer.from(secrets.apiKeyEncrypted, 'base64').toString('utf8'), encrypted: false };
      }
    } catch (err) {
      writeLog('WARN', 'Failed to decrypt stored API key', err);
    }
    return { apiKey: '', encrypted: false };
  });

  ipcMain.handle('studyforge:save-encrypted-api-key', (_event, apiKey) => {
    const cleaned = String(apiKey || '').trim();
    if (!cleaned) {
      if (fs.existsSync(SECRETS_FILE())) {
        fs.unlinkSync(SECRETS_FILE());
      }
      return { ok: true, encrypted: safeStorage.isEncryptionAvailable() };
    }

    if (safeStorage.isEncryptionAvailable()) {
      const enc = safeStorage.encryptString(cleaned).toString('base64');
      atomicWriteJson(SECRETS_FILE(), { mode: 'safeStorage', apiKeyEncrypted: enc }, false);
      return { ok: true, encrypted: true };
    }
    const b64 = Buffer.from(cleaned, 'utf8').toString('base64');
    atomicWriteJson(SECRETS_FILE(), { mode: 'plain', apiKeyEncrypted: b64 }, false);
    return { ok: true, encrypted: false };
  });

  // 4. Native Local File Storage for StudyPacks & MountedFolders
  ipcMain.handle('studyforge:load-study-packs', () => {
    const data = readJsonSafe(PACKS_FILE(), null);
    if (Array.isArray(data)) return data;
    const backup = readJsonSafe(`${PACKS_FILE()}.bak`, null);
    return Array.isArray(backup) ? backup : null;
  });

  ipcMain.handle('studyforge:save-study-packs', (_event, packs) => {
    if (!Array.isArray(packs)) return { ok: false };
    atomicWriteJson(PACKS_FILE(), packs, true);
    const sizeBytes = fs.existsSync(PACKS_FILE()) ? fs.statSync(PACKS_FILE()).size : 0;
    return { ok: true, sizeBytes };
  });

  ipcMain.handle('studyforge:load-mounted-folders', () => {
    const saved = readJsonSafe(FOLDERS_FILE(), []);
    return Array.isArray(saved) ? saved : [];
  });

  ipcMain.handle('studyforge:save-mounted-folders', (_event, folders) => {
    if (!Array.isArray(folders)) return { ok: false };
    // Persist lightweight metadata without binary File objects
    const meta = folders
      .filter((f) => f && f.diskPath)
      .map((f) => ({
        id: f.id,
        name: f.name,
        diskPath: f.diskPath,
        mountedAt: f.mountedAt,
      }));
    atomicWriteJson(FOLDERS_FILE(), meta, false);
    return { ok: true };
  });

  // 5. Real Disk Folder Picking, Scanning, Reading & Live Watching
  ipcMain.handle('studyforge:pick-disk-folder', async () => {
    if (!mainWindow) return { canceled: true };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择本地课程资料文件夹（支持实时同步新增/修改文件）',
      properties: ['openDirectory'],
    });
    if (result.canceled || !result.filePaths?.[0]) {
      return { canceled: true };
    }
    const diskPath = result.filePaths[0];
    const { rootName, entries } = scanDirectoryEntries(diskPath);
    const id = `disk_${Buffer.from(diskPath).toString('base64url').slice(0, 24)}`;
    const settings = readDesktopSettings();
    if (settings.autoWatchFolders) {
      startFolderWatcher(id, diskPath);
    }
    return {
      canceled: false,
      folder: {
        id,
        name: rootName,
        diskPath,
        mountedAt: Date.now(),
        entries,
      },
    };
  });

  ipcMain.handle('studyforge:scan-disk-folder', (_event, { folderId, diskPath, watch }) => {
    if (!diskPath || !fs.existsSync(diskPath)) {
      stopFolderWatcher(folderId);
      return { missing: true, entries: [] };
    }
    const { rootName, entries } = scanDirectoryEntries(diskPath);
    const settings = readDesktopSettings();
    if (watch !== false && settings.autoWatchFolders) {
      startFolderWatcher(folderId, diskPath);
    }
    return { missing: false, name: rootName, entries };
  });

  ipcMain.handle('studyforge:unwatch-disk-folder', (_event, folderId) => {
    stopFolderWatcher(folderId);
    return { ok: true };
  });

  ipcMain.handle('studyforge:read-disk-file', (_event, diskPath) => {
    if (!diskPath || !fs.existsSync(diskPath)) {
      throw new Error('磁盘原文件不存在或已被移动');
    }
    const stat = fs.statSync(diskPath);
    const buf = fs.readFileSync(diskPath);
    return {
      bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
      size: stat.size,
      mtimeMs: Math.round(stat.mtimeMs),
      name: path.basename(diskPath),
    };
  });

  ipcMain.handle('studyforge:stat-disk-files', (_event, paths) => {
    if (!Array.isArray(paths)) return {};
    const out = {};
    for (const p of paths) {
      if (typeof p !== 'string' || !p) continue;
      try {
        if (!fs.existsSync(p)) {
          out[p] = { exists: false };
        } else {
          const st = fs.statSync(p);
          out[p] = { exists: true, size: st.size, mtimeMs: Math.round(st.mtimeMs) };
        }
      } catch {
        out[p] = { exists: false };
      }
    }
    return out;
  });

  // 6. Native Export (Save File & Print to PDF)
  ipcMain.handle('studyforge:save-file-dialog', async (_event, { defaultName, content, filters }) => {
    if (!mainWindow) return { canceled: true };
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: defaultName,
      filters: Array.isArray(filters) ? filters : undefined,
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    fs.writeFileSync(result.filePath, String(content ?? ''), 'utf8');
    return { canceled: false, filePath: result.filePath };
  });

  ipcMain.handle('studyforge:export-pdf-dialog', async (_event, { defaultName }) => {
    if (!mainWindow) return { canceled: true };
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: defaultName || '复习资料.pdf',
      filters: [{ name: 'PDF 文档', extensions: ['pdf'] }],
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    const pdfBuffer = await mainWindow.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { marginType: 'default' },
    });
    fs.writeFileSync(result.filePath, pdfBuffer);
    return { canceled: false, filePath: result.filePath };
  });

  // 7. Storage Info, Logs, Update Check & Busy State
  const getResolvedAppVersion = () => {
    if (app.isPackaged) return app.getVersion();
    const pkg = readJsonSafe(path.join(__dirname, '..', 'package.json'), null);
    return (pkg && typeof pkg.version === 'string' && pkg.version.trim()) || app.getVersion();
  };

  ipcMain.handle('studyforge:get-app-info', () => {
    const packsSizeBytes = fs.existsSync(PACKS_FILE()) ? fs.statSync(PACKS_FILE()).size : 0;
    return {
      appVersion: getResolvedAppVersion(),
      appName: app.getName(),
      electronVersion: process.versions.electron,
      chromeVersion: process.versions.chrome,
      nodeVersion: process.versions.node,
      platform: process.platform,
      arch: process.arch,
      userDataDir: app.getPath('userData'),
      dataDir: DATA_DIR(),
      logsDir: LOGS_DIR(),
      packsSizeBytes,
      safeStorageAvailable: safeStorage.isEncryptionAvailable(),
    };
  });

  ipcMain.handle('studyforge:open-path', async (_event, { kind, customPath }) => {
    if (kind === 'custom') {
      const target = String(customPath || '').trim();
      if (!target || !fs.existsSync(target)) {
        return { ok: false, error: '目标路径不存在' };
      }
      const err = await shell.openPath(target);
      return { ok: !err, error: err || '' };
    }
    const target =
      kind === 'data'
        ? DATA_DIR()
        : kind === 'logs'
        ? LOGS_DIR()
        : app.getPath('userData');
    ensureDir(target);
    const err = await shell.openPath(target);
    return { ok: !err, error: err || '' };
  });

  // 7b. Borrowed & refined from Hanchuang: Async WPS-aware Original Opener & Offline Windows WinRT OCR
  let cachedWpsExes = null;
  function execFileAsync(file, args, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
      execFile(
        file,
        args,
        { encoding: 'utf8', windowsHide: true, timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 },
        (err, stdout) => {
          if (err) return reject(err);
          resolve(String(stdout || ''));
        }
      );
    });
  }

  function buildWpsExesFromWriter(writerExe) {
    const dir = path.dirname(writerExe);
    const local = (name) => {
      const candidate = path.join(dir, name);
      return fs.existsSync(candidate) ? candidate : null;
    };
    return {
      writer: writerExe,
      presentation: local('wpp.exe'),
      spreadsheet: local('et.exe'),
      pdf: local('wpspdf.exe'),
    };
  }

  async function detectWpsExesAsync() {
    if (cachedWpsExes) return cachedWpsExes;
    if (process.platform !== 'win32') {
      cachedWpsExes = { writer: null, presentation: null, spreadsheet: null, pdf: null };
      return cachedWpsExes;
    }
    const keys = [
      'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\wps.exe',
      'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\wps.exe',
      'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\App Paths\\wps.exe',
    ];
    for (const key of keys) {
      try {
        const out = await execFileAsync('reg', ['query', key, '/ve'], 2500);
        const match = /REG_SZ\s+(.+\.exe)/i.exec(out);
        if (match && fs.existsSync(match[1].trim())) {
          cachedWpsExes = buildWpsExesFromWriter(match[1].trim());
          return cachedWpsExes;
        }
      } catch {
        // try next registry hive
      }
    }
    const roots = [
      path.join(process.env.LOCALAPPDATA || '', 'Kingsoft', 'WPS Office'),
      path.join(process.env.ProgramFiles || '', 'WPS Office'),
      path.join(process.env['ProgramFiles(x86)'] || '', 'WPS Office'),
      path.join(os.homedir(), 'AppData', 'Local', 'Kingsoft', 'WPS Office'),
    ];
    for (const root of roots) {
      if (!root || !fs.existsSync(root)) continue;
      try {
        const versions = fs.readdirSync(root).sort().reverse();
        for (const ver of versions) {
          const writer = path.join(root, ver, 'office6', 'wps.exe');
          if (fs.existsSync(writer)) {
            cachedWpsExes = buildWpsExesFromWriter(writer);
            return cachedWpsExes;
          }
        }
      } catch {
        // ignore unreadable install dir
      }
    }
    cachedWpsExes = { writer: null, presentation: null, spreadsheet: null, pdf: null };
    return cachedWpsExes;
  }

  ipcMain.handle('studyforge:open-disk-file', async (_event, diskPath) => {
    const target = String(diskPath || '').trim();
    if (!target || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
      return { ok: false, mode: 'none', message: '原文件已不在原磁盘路径，请检查文件夹状态。' };
    }
    const ext = path.extname(target).toLowerCase();
    const wps = await detectWpsExesAsync();
    let wpsExe = null;
    if (ext === '.ppt' || ext === '.pptx') wpsExe = wps.presentation;
    else if (ext === '.doc' || ext === '.docx') wpsExe = wps.writer;
    else if (ext === '.xls' || ext === '.xlsx' || ext === '.csv') wpsExe = wps.spreadsheet;
    else if (ext === '.pdf') wpsExe = wps.pdf;

    if (wpsExe) {
      try {
        const child = spawn(wpsExe, [target], {
          detached: true,
          stdio: 'ignore',
          windowsHide: false,
        });
        child.unref();
        return { ok: true, mode: 'wps', message: `已调用 WPS (${path.basename(wpsExe)}) 打开原件` };
      } catch {
        // fall through to system default
      }
    }

    const err = await shell.openPath(target);
    if (err) return { ok: false, mode: 'none', message: `打开原件失败：${err}` };
    return { ok: true, mode: 'system', message: '已用系统默认程序打开原件' };
  });

  function normalizeOcrText(raw) {
    return String(raw || '')
      .split(/\r?\n/)
      .map((line) => {
        let text = line.replace(/\s+/g, ' ').trim();
        text = text.replace(/(?<=[\u3400-\u9fff]) (?=[\u3400-\u9fff])/g, '');
        text = text.replace(/(?<=[\u3400-\u9fff]) (?=[，。、；：！？）》」』])/g, '');
        text = text.replace(/(?<=[（《「『]) (?=[\u3400-\u9fff])/g, '');
        return text;
      })
      .filter(Boolean)
      .join('\n');
  }

  const WIN_OCR_PS1 = [
    'param([Parameter(Mandatory = $true)][string]$Path, [string]$Language = "zh-Hans-CN")',
    '$ErrorActionPreference = "Stop"',
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
    'Add-Type -AssemblyName System.Runtime.WindowsRuntime',
    '$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]',
    '$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]',
    '$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]',
    '$null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]',
    '$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq \'IAsyncOperation`1\' })[0]',
    'function Await($WinRtTask, $ResultType) {',
    '  $t = $asTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask))',
    '  $t.Wait(-1) | Out-Null',
    '  $t.Result',
    '}',
    '$full = [IO.Path]::GetFullPath($Path)',
    '$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($full)) ([Windows.Storage.StorageFile])',
    '$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])',
    '$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])',
    '$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])',
    '$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language -ArgumentList $Language))',
    'if ($null -eq $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }',
    'if ($null -eq $engine) { throw "No Windows OCR language pack available" }',
    '$res = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])',
    '$lines = @($res.Lines | ForEach-Object { $_.Text })',
    '$payload = @{ text = ($lines -join "`n"); language = $engine.RecognizerLanguage.LanguageTag }',
    '[Console]::Out.Write((ConvertTo-Json -Compress -Depth 3 $payload))',
  ].join('\n');

  ipcMain.handle('studyforge:ocr-image', async (_event, { bytes, ext }) => {
    if (process.platform !== 'win32') {
      return { ok: false, text: '', error: '当前本机离线 OCR 仅支持 Windows 10/11' };
    }
    if (!bytes || !bytes.length || bytes.length > 20 * 1024 * 1024) {
      return { ok: false, text: '', error: '图片数据无效或超过 20MB 限制' };
    }
    const cleanExt = ['png', 'jpg', 'jpeg', 'webp', 'bmp'].includes(String(ext || '').toLowerCase())
      ? String(ext).toLowerCase()
      : 'jpg';
    const tmpDir = os.tmpdir();
    const id = randomUUID();
    const imgPath = path.join(tmpDir, `sf-ocr-${id}.${cleanExt}`);
    const psPath = path.join(tmpDir, `sf-ocr-${id}.ps1`);
    const psExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

    try {
      fs.writeFileSync(imgPath, Buffer.from(bytes));
      fs.writeFileSync(psPath, `\ufeff${WIN_OCR_PS1}`, 'utf8');
      const stdout = await execFileAsync(
        fs.existsSync(psExe) ? psExe : 'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psPath, '-Path', imgPath],
        20000
      );
      const parsed = JSON.parse(stdout.trim());
      const normalized = normalizeOcrText(parsed?.text || '');
      return {
        ok: Boolean(normalized),
        text: normalized,
        language: typeof parsed?.language === 'string' ? parsed.language : '',
      };
    } catch (err) {
      writeLog('WARN', 'Windows WinRT OCR failed', err);
      return { ok: false, text: '', error: err?.message || 'Windows 本机 OCR 调用失败' };
    } finally {
      try {
        if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
      } catch {
        // ignore
      }
      try {
        if (fs.existsSync(psPath)) fs.unlinkSync(psPath);
      } catch {
        // ignore
      }
    }
  });

  ipcMain.handle('studyforge:check-updates', async (_event, repoOrUrl) => {
    const input = String(repoOrUrl || '').trim() || DEFAULT_DESKTOP_SETTINGS.updateRepoOrManifestUrl;
    const currentVersion = getResolvedAppVersion();
    if (!input) {
      return {
        ok: false,
        configured: false,
        currentVersion,
        message: '尚未配置更新源（可填写 GitHub 仓库如 owner/repo 或版本清单 JSON 地址）。',
      };
    }

    let targetUrl = input;
    if (/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(input)) {
      targetUrl = `https://api.github.com/repos/${input}/releases/latest`;
    }

    try {
      validateHttpUrl(targetUrl);
      const res = await net.fetch(targetUrl, {
        headers: { Accept: 'application/json', 'User-Agent': 'StudyForge-Desktop' },
      });
      if (!res.ok) {
        return {
          ok: false,
          configured: true,
          currentVersion,
          message: `检查更新失败：HTTP ${res.status}`,
        };
      }
      const data = await res.json();
      const latestVersion = String(data?.tag_name || data?.version || '').replace(/^v/i, '');
      const downloadUrl = String(data?.html_url || data?.downloadUrl || data?.url || '');
      const notes = String(data?.body || data?.notes || '').slice(0, 600);

      if (!latestVersion) {
        return {
          ok: false,
          configured: true,
          currentVersion,
          message: '更新源未返回有效的版本号字段（tag_name / version）。',
        };
      }

      const cmp = compareSemver(latestVersion, currentVersion);
      return {
        ok: true,
        configured: true,
        currentVersion,
        latestVersion,
        hasUpdate: cmp > 0,
        downloadUrl,
        notes,
        message:
          cmp > 0
            ? `发现新版本 v${latestVersion}（当前 v${currentVersion}）`
            : `当前已是最新版本（v${currentVersion}）`,
      };
    } catch (err) {
      return {
        ok: false,
        configured: true,
        currentVersion,
        message: `检查更新异常：${err?.message || '请检查网络连接或更新源地址'}`,
      };
    }
  });

  ipcMain.on('studyforge:set-busy-state', (_event, busy) => {
    isRendererBusy = Boolean(busy);
  });
}

function loadWindowState() {
  const saved = readJsonSafe(WINDOW_STATE_FILE(), null);
  const fallback = { width: 1360, height: 860, isMaximized: false };
  if (!saved || typeof saved.width !== 'number' || typeof saved.height !== 'number') {
    return fallback;
  }
  const width = Math.max(960, Math.min(3840, saved.width));
  const height = Math.max(640, Math.min(2160, saved.height));

  if (typeof saved.x === 'number' && typeof saved.y === 'number') {
    const displays = screen.getAllDisplays();
    const visibleOnAny = displays.some((d) => {
      const b = d.workArea;
      return (
        saved.x + 120 > b.x &&
        saved.x < b.x + b.width - 120 &&
        saved.y + 80 > b.y &&
        saved.y < b.y + b.height - 80
      );
    });
    if (visibleOnAny) {
      return { x: saved.x, y: saved.y, width, height, isMaximized: Boolean(saved.isMaximized) };
    }
  }
  return { width, height, isMaximized: Boolean(saved.isMaximized) };
}

function createMissingDistHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>学脉 StudyForge</title></head>
<body style="font-family: 'Microsoft YaHei', sans-serif; background:#F8F7F4; color:#1C1917; display:flex; align-items:center; justify-content:center; height:100vh; margin:0;">
  <div style="max-width:520px; background:#fff; border:1px solid #E7E5E4; border-radius:16px; padding:28px; line-height:1.7;">
    <h2 style="margin-top:0;">尚未构建前端静态资源 (dist/index.html)</h2>
    <p>请在项目根目录先执行构建，再启动桌面应用：</p>
    <pre style="background:#1C1917; color:#F5F5F4; padding:12px; border-radius:10px; overflow:auto;">npm run build</pre>
    <p style="font-size:13px; color:#57534E;">或使用开发模式一键启动：<code>npm run electron:dev</code></p>
  </div>
</body>
</html>`;
}

function createWindow() {
  const winState = loadWindowState();
  const iconPath = path.join(__dirname, 'icon.ico');
  mainWindow = new BrowserWindow({
    x: winState.x,
    y: winState.y,
    width: winState.width,
    height: winState.height,
    minWidth: 960,
    minHeight: 640,
    title: '学脉 StudyForge — 智能课件复习与押题工作台',
    ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
    backgroundColor: '#F8F7F4',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (winState.isMaximized) {
    mainWindow.maximize();
  }

  let saveBoundsTimer = null;
  const persistBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const isMaximized = mainWindow.isMaximized();
    const bounds = isMaximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    atomicWriteJson(
      WINDOW_STATE_FILE(),
      { ...bounds, isMaximized },
      false
    );
  };
  const scheduleBoundsSave = () => {
    if (saveBoundsTimer) clearTimeout(saveBoundsTimer);
    saveBoundsTimer = setTimeout(persistBounds, 350);
  };
  mainWindow.on('resize', scheduleBoundsSave);
  mainWindow.on('move', scheduleBoundsSave);

  // Desktop keyboard shortcuts: F12 DevTools, Ctrl+, Settings
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F12') {
      mainWindow?.webContents.toggleDevTools();
      event.preventDefault();
    } else if ((input.control || input.meta) && input.key === ',') {
      mainWindow?.webContents.send('studyforge:open-settings');
      event.preventDefault();
    }
  });

  // Open external links in system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    if (devUrl && targetUrl.startsWith(devUrl)) return;
    if (targetUrl.startsWith('file://')) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(targetUrl)) {
      void shell.openExternal(targetUrl);
    }
  });

  mainWindow.on('close', (event) => {
    persistBounds();
    const settings = readDesktopSettings();
    const busy = isRendererBusy || activeStreams.size > 0;
    if (busy && settings.confirmOnCloseWhileBusy) {
      const choice = dialog.showMessageBoxSync(mainWindow, {
        type: 'question',
        buttons: ['继续留在应用', '确认直接退出'],
        defaultId: 0,
        cancelId: 0,
        title: 'AI 任务正在进行中',
        message: '当前有 AI 生成或对话正在进行，直接退出将中断进度。确定要退出吗？',
      });
      if (choice === 0) {
        event.preventDefault();
      }
    }
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    const distHtml = path.join(__dirname, '..', 'dist', 'index.html');
    if (fs.existsSync(distHtml)) {
      void mainWindow.loadFile(distHtml);
    } else {
      void mainWindow.loadURL(
        `data:text/html;charset=utf-8,${encodeURIComponent(createMissingDistHtml())}`
      );
    }
  }

  mainWindow.on('closed', () => {
    if (saveBoundsTimer) clearTimeout(saveBoundsTimer);
    for (const ctrl of activeStreams.values()) {
      ctrl.abort();
    }
    activeStreams.clear();
    for (const id of Array.from(activeWatchers.keys())) {
      stopFolderWatcher(id);
    }
    mainWindow = null;
  });
}

// Single-instance lock prevents two app windows overwriting the same local JSON files
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const settings = readDesktopSettings();
    await applyProxySettings(settings);
    setupIpcHandlers();
    createWindow();
    writeLog('INFO', `StudyForge started (Electron ${process.versions.electron})`);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
