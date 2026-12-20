import type { FolderFileEntry, MountedFolder } from '../types';
import { detectFileKind } from './fileParser';

const IGNORED_NAMES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

function isIgnoredFile(name: string, relativePath: string): boolean {
  if (IGNORED_NAMES.has(name)) return true;
  if (name.startsWith('~$') || name.startsWith('._')) return true;
  if (relativePath.split('/').some((seg) => seg.startsWith('.') || seg === '__MACOSX' || seg === 'node_modules')) {
    return true;
  }
  return false;
}

export function buildMountedFolderFromFiles(files: File[], fallbackName = '已上传文件夹'): MountedFolder | null {
  const entries: FolderFileEntry[] = [];
  let rootName = fallbackName;

  for (const file of files) {
    const rawPath = (file as any).webkitRelativePath || (file as any)._relativePath || file.name;
    const normalizedPath = String(rawPath).replace(/\\/g, '/').replace(/^\/+/, '');
    if (isIgnoredFile(file.name, normalizedPath)) continue;

    const segments = normalizedPath.split('/');
    if (segments.length > 1 && rootName === fallbackName) {
      rootName = segments[0];
    }

    const folderPath = segments.length > 1 ? segments.slice(0, -1).join('/') : rootName;
    const kind = detectFileKind(file.name, file.type);
    const supported = kind !== 'other';

    entries.push({
      id: `entry_${normalizedPath}_${file.size}_${file.lastModified}`,
      name: file.name,
      relativePath: normalizedPath,
      folderPath,
      size: file.size,
      kind,
      supported,
      file,
    });
  }

  if (entries.length === 0) return null;

  entries.sort((a, b) => a.relativePath.localeCompare(b.relativePath, 'zh-CN', { numeric: true }));

  return {
    id: `folder_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: rootName,
    entries,
    mountedAt: Date.now(),
  };
}

export interface FolderTreeNode {
  name: string;
  fullPath: string;
  subfolders: FolderTreeNode[];
  files: FolderFileEntry[];
}

export function buildFolderTree(folder: MountedFolder): FolderTreeNode {
  const root: FolderTreeNode = {
    name: folder.name,
    fullPath: folder.name,
    subfolders: [],
    files: [],
  };

  const dirMap = new Map<string, FolderTreeNode>();
  dirMap.set(folder.name, root);

  for (const entry of folder.entries) {
    const parts = entry.relativePath.split('/');
    // Ensure root segment aligns with folder.name
    const dirParts = parts.length > 1 ? parts.slice(0, -1) : [folder.name];
    let current = root;
    let accPath = folder.name;

    const startIdx = dirParts[0] === folder.name ? 1 : 0;
    for (let i = startIdx; i < dirParts.length; i++) {
      const seg = dirParts[i];
      accPath = `${accPath}/${seg}`;
      let next = dirMap.get(accPath);
      if (!next) {
        next = {
          name: seg,
          fullPath: accPath,
          subfolders: [],
          files: [],
        };
        dirMap.set(accPath, next);
        current.subfolders.push(next);
      }
      current = next;
    }

    current.files.push(entry);
  }

  const sortTree = (node: FolderTreeNode) => {
    node.subfolders.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));
    node.files.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));
    node.subfolders.forEach(sortTree);
  };
  sortTree(root);

  return root;
}

export async function readFolderEntryAsFile(entry: FolderFileEntry): Promise<File> {
  if (entry.diskPath && typeof window !== 'undefined' && window.studyForgeElectron?.readDiskFile) {
    const res = await window.studyForgeElectron.readDiskFile(entry.diskPath);
    const bytes = res.bytes instanceof Uint8Array ? res.bytes : new Uint8Array(res.bytes);
    return new File([new Uint8Array(bytes)], res.name || entry.name, {
      lastModified: res.mtimeMs || Date.now(),
    });
  }
  if (entry.file && typeof entry.file.arrayBuffer === 'function') {
    return entry.file;
  }
  throw new Error(`无法读取文件：${entry.name}`);
}

export function collectNodeSupportedIds(node: FolderTreeNode): string[] {
  const ids: string[] = [];
  for (const f of node.files) {
    if (f.supported) ids.push(f.id);
  }
  for (const sub of node.subfolders) {
    ids.push(...collectNodeSupportedIds(sub));
  }
  return ids;
}

/**
 * Traverse DataTransfer items to separate dropped folders from standalone files.
 */
async function readEntryRecursively(entry: any, prefix = ''): Promise<File[]> {
  if (entry.isFile) {
    return new Promise((resolve) => {
      entry.file(
        (file: File) => {
          (file as any)._relativePath = prefix ? `${prefix}/${file.name}` : file.name;
          resolve([file]);
        },
        () => resolve([])
      );
    });
  }

  if (entry.isDirectory) {
    const dirReader = entry.createReader();
    const allChildren: any[] = [];

    const readBatch = (): Promise<any[]> =>
      new Promise((resolve) => {
        dirReader.readEntries(
          (batch: any[]) => resolve(batch),
          () => resolve([])
        );
      });

    while (true) {
      const batch = await readBatch();
      if (!batch || batch.length === 0) break;
      allChildren.push(...batch);
    }

    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
    const nested = await Promise.all(allChildren.map((child) => readEntryRecursively(child, nextPrefix)));
    return nested.flat();
  }

  return [];
}

export async function extractDroppedItems(
  dataTransfer: DataTransfer
): Promise<{ folders: MountedFolder[]; looseFiles: File[] }> {
  const items = Array.from(dataTransfer.items || []);
  const folders: MountedFolder[] = [];
  const looseFiles: File[] = [];

  const hasWebkitEntries = items.some((it) => typeof (it as any).webkitGetAsEntry === 'function');
  if (!hasWebkitEntries) {
    return { folders: [], looseFiles: Array.from(dataTransfer.files || []) };
  }

  for (const item of items) {
    const entry = (item as any).webkitGetAsEntry?.();
    if (!entry) continue;
    if (entry.isDirectory) {
      const dirFiles = await readEntryRecursively(entry, '');
      const mounted = buildMountedFolderFromFiles(dirFiles, entry.name);
      if (mounted) folders.push(mounted);
    } else if (entry.isFile) {
      const file = item.getAsFile();
      if (file) looseFiles.push(file);
    }
  }

  return { folders, looseFiles };
}
