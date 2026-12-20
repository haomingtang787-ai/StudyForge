import type { DesktopAppSettings, MountedFolder, StudyPack } from '../types';

const DB_NAME = 'studyforge_local_db_v1';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const KEY_PACKS = 'study_packs';
const KEY_FOLDERS = 'mounted_folders';
const LEGACY_PACKS_KEY = 'studyforge_packs_v1';

export const DEFAULT_DESKTOP_SETTINGS: DesktopAppSettings = {
  proxyMode: 'system',
  customProxyUrl: '',
  requestTimeoutSec: 120,
  autoWatchFolders: true,
  autoSyncUpdatedFiles: false,
  confirmOnCloseWhileBusy: true,
  updateRepoOrManifestUrl: 'haomingtang787-ai/StudyForge',
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const store = tx.objectStore(STORE_KV);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const store = tx.objectStore(STORE_KV);
      const req = store.put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // non-fatal storage error
  }
}

export async function loadStudyPacksFromIdb(): Promise<StudyPack[] | null> {
  const bridge = typeof window !== 'undefined' ? window.studyForgeElectron : undefined;
  if (bridge?.loadStudyPacks) {
    try {
      const fromNative = await bridge.loadStudyPacks();
      if (Array.isArray(fromNative) && fromNative.length > 0) {
        return fromNative;
      }
    } catch {
      // fall through to IndexedDB migration
    }
  }

  const fromIdb = await idbGet<StudyPack[]>(KEY_PACKS);
  if (Array.isArray(fromIdb) && fromIdb.length > 0) {
    if (bridge?.saveStudyPacks) {
      void bridge.saveStudyPacks(fromIdb);
    }
    return fromIdb;
  }

  // Transparent one-time migration from legacy localStorage
  try {
    const raw = localStorage.getItem(LEGACY_PACKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        await idbSet(KEY_PACKS, parsed);
        if (bridge?.saveStudyPacks) {
          void bridge.saveStudyPacks(parsed);
        }
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export async function saveStudyPacksToIdb(packs: StudyPack[]): Promise<void> {
  const bridge = typeof window !== 'undefined' ? window.studyForgeElectron : undefined;
  if (bridge?.saveStudyPacks) {
    try {
      await bridge.saveStudyPacks(packs);
    } catch {
      // non-fatal native write error
    }
  }
  // Keep IndexedDB mirror as secondary fallback
  await idbSet(KEY_PACKS, packs);
}

export async function loadMountedFoldersFromIdb(): Promise<MountedFolder[]> {
  const bridge = typeof window !== 'undefined' ? window.studyForgeElectron : undefined;
  const result: MountedFolder[] = [];

  if (bridge?.loadMountedFolders && bridge?.scanDiskFolder) {
    try {
      const savedDisk = await bridge.loadMountedFolders();
      for (const meta of savedDisk) {
        if (!meta?.diskPath) continue;
        const scan = await bridge.scanDiskFolder({
          folderId: meta.id,
          diskPath: meta.diskPath,
        });
        result.push({
          id: meta.id,
          name: scan.name || meta.name,
          diskPath: meta.diskPath,
          missing: scan.missing,
          entries: scan.entries || [],
          mountedAt: meta.mountedAt || Date.now(),
        });
      }
    } catch {
      // non-fatal
    }
  }

  const saved = await idbGet<MountedFolder[]>(KEY_FOLDERS);
  if (Array.isArray(saved)) {
    for (const folder of saved) {
      if (!folder || typeof folder.id !== 'string' || !Array.isArray(folder.entries)) continue;
      if (folder.diskPath && result.some((r) => r.diskPath === folder.diskPath)) continue;
      const validEntries = folder.entries.filter(
        (e) => e && e.file && typeof e.file.arrayBuffer === 'function'
      );
      if (validEntries.length > 0) {
        result.push({ ...folder, entries: validEntries });
      }
    }
  }

  return result;
}

export async function saveMountedFoldersToIdb(folders: MountedFolder[]): Promise<void> {
  const bridge = typeof window !== 'undefined' ? window.studyForgeElectron : undefined;
  if (bridge?.saveMountedFolders) {
    try {
      await bridge.saveMountedFolders(folders.filter((f) => Boolean(f.diskPath)));
    } catch {
      // ignore
    }
  }
  const browserOnly = folders.filter((f) => !f.diskPath);
  await idbSet(KEY_FOLDERS, browserOnly);
}
