import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Flame,
  Folder,
  FolderOpen,
  FolderPlus,
  Loader2,
  Presentation,
  Radio,
  RefreshCw,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import type { FileKind, FolderFileEntry, MountedFolder, UploadedFile } from '../types';
import {
  buildFolderTree,
  collectNodeSupportedIds,
  type FolderTreeNode,
} from '../services/folderService';
import { formatFileSize } from '../services/fileParser';

interface Props {
  folders: MountedFolder[];
  importedFiles: UploadedFile[];
  isImporting: boolean;
  onImportSelected: (
    entries: FolderFileEntry[],
    mode: 'append' | 'replace',
    role?: 'courseware' | 'past_exam'
  ) => Promise<void>;
  onAddFolderClick: () => void;
  onRemoveFolder: (folderId: string) => void;
  onRefreshDiskFolder?: (folderId: string) => void;
  defaultRole?: 'courseware' | 'past_exam';
}

const KIND_BADGE: Record<FileKind, { label: string; cls: string; Icon: React.FC<any> }> = {
  pdf: { label: 'PDF', cls: 'bg-rose-50 text-rose-700 border-rose-200', Icon: FileText },
  docx: { label: 'DOCX', cls: 'bg-blue-50 text-blue-700 border-blue-200', Icon: FileText },
  pptx: { label: 'PPTX', cls: 'bg-amber-50 text-amber-700 border-amber-200', Icon: Presentation },
  markdown: { label: 'MD', cls: 'bg-purple-50 text-purple-700 border-purple-200', Icon: FileCode2 },
  text: { label: 'TXT', cls: 'bg-stone-100 text-stone-700 border-stone-200', Icon: FileSpreadsheet },
  image: { label: '图片', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', Icon: FileImage },
  other: { label: '其他', cls: 'bg-stone-100 text-stone-400 border-stone-200', Icon: FileText },
};

export const FolderBrowserPanel: React.FC<Props> = ({
  folders,
  importedFiles,
  isImporting,
  onImportSelected,
  onAddFolderClick,
  onRemoveFolder,
  onRefreshDiskFolder,
  defaultRole = 'courseware',
}) => {
  const [activeFolderId, setActiveFolderId] = useState<string>(folders[0]?.id || '');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lastClickedId, setLastClickedId] = useState<string | null>(null);
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (folders.length > 0 && !folders.some((f) => f.id === activeFolderId)) {
      setActiveFolderId(folders[0].id);
      setSelectedIds(new Set());
      setLastClickedId(null);
    }
  }, [folders, activeFolderId]);

  const activeFolder = folders.find((f) => f.id === activeFolderId) || folders[0];

  const importedPathSet = useMemo(() => {
    const set = new Set<string>();
    for (const f of importedFiles) {
      if (f.relativePath) set.add(f.relativePath);
      set.add(f.name);
    }
    return set;
  }, [importedFiles]);

  const tree = useMemo(() => {
    if (!activeFolder) return null;
    return buildFolderTree(activeFolder);
  }, [activeFolder]);

  const supportedEntries = useMemo(() => {
    if (!activeFolder) return [];
    return activeFolder.entries.filter((e) => e.supported);
  }, [activeFolder]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || !activeFolder) return null;
    return activeFolder.entries.filter((e) =>
      `${e.name} ${e.relativePath}`.toLowerCase().includes(q)
    );
  }, [activeFolder, search]);

  const recentAddedSet = useMemo(
    () => new Set(activeFolder?.recentChanges?.added || []),
    [activeFolder]
  );
  const recentModifiedSet = useMemo(
    () => new Set(activeFolder?.recentChanges?.modified || []),
    [activeFolder]
  );

  if (!activeFolder || !tree) return null;

  const isDirExpanded = (path: string, depth: number) => {
    if (path in expandedDirs) return expandedDirs[path];
    return depth < 2;
  };

  const toggleDirExpand = (path: string, depth: number) => {
    const current = isDirExpanded(path, depth);
    setExpandedDirs((prev) => ({ ...prev, [path]: !current }));
  };

  const toggleFileSelect = (entry: FolderFileEntry, shiftKey = false) => {
    if (!entry.supported) return;
    if (shiftKey && lastClickedId) {
      const idxA = supportedEntries.findIndex((e) => e.id === lastClickedId);
      const idxB = supportedEntries.findIndex((e) => e.id === entry.id);
      if (idxA !== -1 && idxB !== -1) {
        const [start, end] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
        setSelectedIds((prev) => {
          const next = new Set(prev);
          for (let i = start; i <= end; i++) {
            next.add(supportedEntries[i].id);
          }
          return next;
        });
        setLastClickedId(entry.id);
        return;
      }
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(entry.id)) next.delete(entry.id);
      else next.add(entry.id);
      return next;
    });
    setLastClickedId(entry.id);
  };

  const toggleNodeSelect = (node: FolderTreeNode) => {
    const nodeIds = collectNodeSupportedIds(node);
    if (nodeIds.length === 0) return;
    const allSelected = nodeIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        nodeIds.forEach((id) => next.delete(id));
      } else {
        nodeIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const selectedEntries = activeFolder.entries.filter((e) => selectedIds.has(e.id) && e.supported);

  const handleSelectAllSupported = () => {
    setSelectedIds(new Set(supportedEntries.map((e) => e.id)));
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleAction = async (
    mode: 'append' | 'replace',
    role: 'courseware' | 'past_exam' = defaultRole
  ) => {
    if (selectedEntries.length === 0 || isImporting) return;
    await onImportSelected(selectedEntries, mode, role);
    setSelectedIds(new Set());
  };

  const renderFileRow = (entry: FolderFileEntry, showFullPath = false) => {
    const checked = selectedIds.has(entry.id);
    const alreadyImported =
      importedPathSet.has(entry.relativePath) || importedPathSet.has(entry.name);
    const isRecentAdded = recentAddedSet.has(entry.relativePath);
    const isRecentModified = recentModifiedSet.has(entry.relativePath);
    const badge = KIND_BADGE[entry.kind];
    const Icon = badge.Icon;

    return (
      <div
        key={entry.id}
        onClick={(e) => toggleFileSelect(entry, e.shiftKey)}
        className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs transition select-none ${
          !entry.supported
            ? 'opacity-45 cursor-not-allowed'
            : checked
            ? 'bg-indigo-50/80 text-indigo-950 cursor-pointer'
            : 'hover:bg-stone-100/80 text-stone-700 cursor-pointer'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {entry.supported ? (
            checked ? (
              <CheckSquare className="w-4 h-4 text-indigo-600 shrink-0" />
            ) : (
              <Square className="w-4 h-4 text-stone-300 shrink-0" />
            )
          ) : (
            <Square className="w-4 h-4 text-stone-200 shrink-0" />
          )}
          <span
            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 ${badge.cls}`}
          >
            <Icon className="w-3 h-3" />
            {badge.label}
          </span>
          <div className="min-w-0">
            <div className="font-medium truncate">{entry.name}</div>
            {showFullPath && (
              <div className="text-[10px] text-stone-400 truncate">{entry.folderPath}</div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isRecentAdded && (
            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
              新增
            </span>
          )}
          {isRecentModified && (
            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
              磁盘已更新
            </span>
          )}
          {entry.size > 5 * 1024 * 1024 && (
            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px]">
              大文件
            </span>
          )}
          {alreadyImported && (
            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-medium">
              <Check className="w-2.5 h-2.5" />
              已导入
            </span>
          )}
          {!entry.supported && (
            <span className="text-[10px] text-stone-400">暂不支持</span>
          )}
          <span className="text-[11px] font-mono text-stone-400">
            {formatFileSize(entry.size)}
          </span>
        </div>
      </div>
    );
  };

  const renderTreeNode = (node: FolderTreeNode, depth = 0) => {
    const expanded = isDirExpanded(node.fullPath, depth);
    const nodeIds = collectNodeSupportedIds(node);
    const selectedCount = nodeIds.filter((id) => selectedIds.has(id)).length;
    const allSelected = nodeIds.length > 0 && selectedCount === nodeIds.length;
    const partiallySelected = selectedCount > 0 && selectedCount < nodeIds.length;

    return (
      <div key={node.fullPath} className={depth > 0 ? 'ml-4 pl-2 border-l border-stone-200/80' : ''}>
        <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-stone-100/70 transition">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => toggleDirExpand(node.fullPath, depth)}
              className="p-0.5 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => toggleNodeSelect(node)}
              disabled={nodeIds.length === 0}
              className="p-0.5 cursor-pointer disabled:opacity-40"
              title="勾选/取消勾选整个文件夹"
            >
              {allSelected ? (
                <CheckSquare className="w-4 h-4 text-indigo-600" />
              ) : partiallySelected ? (
                <div className="w-4 h-4 rounded border-2 border-indigo-600 bg-indigo-50 flex items-center justify-center">
                  <div className="w-2 h-0.5 bg-indigo-600 rounded" />
                </div>
              ) : (
                <Square className="w-4 h-4 text-stone-300" />
              )}
            </button>
            <button
              type="button"
              onClick={() => toggleDirExpand(node.fullPath, depth)}
              className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
            >
              {expanded ? (
                <FolderOpen className="w-4 h-4 text-amber-500 shrink-0" />
              ) : (
                <Folder className="w-4 h-4 text-amber-500 shrink-0" />
              )}
              <span className="text-xs font-semibold text-stone-800 truncate">{node.name}</span>
              <span className="text-[11px] text-stone-400 shrink-0">({nodeIds.length})</span>
            </button>
          </div>
          {selectedCount > 0 && (
            <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full shrink-0">
              已选 {selectedCount}
            </span>
          )}
        </div>

        {expanded && (
          <div className="mt-0.5 space-y-0.5">
            {node.subfolders.map((sub) => renderTreeNode(sub, depth + 1))}
            <div className="ml-4 space-y-0.5">
              {node.files.map((f) => renderFileRow(f, false))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white border border-indigo-200/80 rounded-2xl overflow-hidden shadow-2xs">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-stone-200 bg-indigo-50/40 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <FolderOpen className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-stone-900">
                已挂载课件文件夹 — 按需勾选本次要复习的文件
              </h3>
              {activeFolder.diskPath && !activeFolder.missing && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold"
                  title={activeFolder.diskPath}
                >
                  <Radio className="w-2.5 h-2.5" />
                  实时监听磁盘
                </span>
              )}
              {activeFolder.missing && (
                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold">
                  磁盘路径不存在或已移动
                </span>
              )}
            </div>
            <p className="text-[11px] text-stone-500 truncate">
              共识别 {supportedEntries.length} 份支持解析的课件
              {activeFolder.diskPath ? ` · ${activeFolder.diskPath}` : '（文件夹在切换课程空间时保持挂载）'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {activeFolder.diskPath && onRefreshDiskFolder && (
            <button
              type="button"
              onClick={() => onRefreshDiskFolder(activeFolder.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-xs font-medium text-stone-700 transition cursor-pointer"
              title="重新扫描磁盘目录"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
              刷新
            </button>
          )}
          <button
            type="button"
            onClick={onAddFolderClick}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-xs font-medium text-stone-700 transition cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5 text-indigo-600" />
            添加其他文件夹
          </button>
        </div>
      </div>

      {/* Live Watch Recent Changes Banner */}
      {activeFolder.recentChanges &&
        (activeFolder.recentChanges.added.length > 0 ||
          activeFolder.recentChanges.modified.length > 0) && (
          <div className="px-5 py-2 bg-indigo-50/80 border-b border-indigo-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950">
            <span>
              实时监听检测到磁盘变动：
              {activeFolder.recentChanges.added.length > 0 &&
                ` 新增 ${activeFolder.recentChanges.added.length} 份`}
              {activeFolder.recentChanges.modified.length > 0 &&
                ` 更新 ${activeFolder.recentChanges.modified.length} 份`}
            </span>
            <button
              type="button"
              onClick={() => {
                const changedIds = activeFolder.entries
                  .filter(
                    (e) =>
                      e.supported &&
                      (recentAddedSet.has(e.relativePath) || recentModifiedSet.has(e.relativePath))
                  )
                  .map((e) => e.id);
                setSelectedIds(new Set(changedIds));
              }}
              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold cursor-pointer"
            >
              一键勾选变动文件
            </button>
          </div>
        )}

      {/* Folder Tabs (when multiple folders mounted) */}
      <div className="px-5 py-2.5 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3 bg-stone-50/50">
        <div className="flex flex-wrap items-center gap-1.5">
          {folders.map((folder) => {
            const active = folder.id === activeFolder.id;
            return (
              <div
                key={folder.id}
                onClick={() => {
                  setActiveFolderId(folder.id);
                  setSelectedIds(new Set());
                  setSearch('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                  active
                    ? 'bg-white border-indigo-300 text-indigo-800 shadow-2xs'
                    : 'bg-stone-100/70 border-transparent text-stone-600 hover:bg-stone-200/60'
                }`}
              >
                <Folder className="w-3.5 h-3.5 text-amber-500" />
                <span className="max-w-[160px] truncate">{folder.name}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveFolder(folder.id);
                    setSelectedIds(new Set());
                  }}
                  className="ml-0.5 p-0.5 rounded hover:bg-rose-50 hover:text-rose-600 text-stone-400 cursor-pointer"
                  title="移除此文件夹"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="relative w-full sm:w-60">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="在文件夹内搜索文件名或章节..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Tree / Search Results Body */}
      <div className="p-3.5 max-h-80 overflow-y-auto space-y-1">
        {filteredEntries ? (
          filteredEntries.length === 0 ? (
            <div className="py-8 text-center text-xs text-stone-400">
              文件夹中未找到包含「{search}」的文件
            </div>
          ) : (
            filteredEntries.map((entry) => renderFileRow(entry, true))
          )
        ) : (
          renderTreeNode(tree, 0)
        )}
      </div>

      {/* Bottom Selection Action Bar */}
      <div className="px-5 py-3 border-t border-stone-200 bg-stone-50/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="text-stone-600">
            已勾选 <strong className="text-indigo-700 font-mono">{selectedEntries.length}</strong> 个文件
            {selectedEntries.length > 0 && (
              <span className="text-stone-400 ml-1">
                ({formatFileSize(selectedEntries.reduce((s, e) => s + e.size, 0))})
              </span>
            )}
          </span>
          <span className="text-[11px] text-stone-400 hidden sm:inline">按住 Shift 点击可连选区间</span>
          <button
            type="button"
            onClick={handleSelectAllSupported}
            className="text-indigo-600 hover:underline cursor-pointer"
          >
            全选支持文件
          </button>
          {selectedEntries.length > 0 && (
            <button
              type="button"
              onClick={handleClearSelection}
              className="text-stone-500 hover:text-stone-800 cursor-pointer"
            >
              清空勾选
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {defaultRole === 'courseware' && importedFiles.length > 0 && (
            <button
              type="button"
              disabled={selectedEntries.length === 0 || isImporting}
              onClick={() => handleAction('replace', 'courseware')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-stone-200 hover:bg-stone-100 disabled:opacity-45 text-xs font-semibold text-stone-700 transition cursor-pointer"
              title="清空现有课件列表，仅使用本次勾选的文件"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              替换为课件 ({selectedEntries.length})
            </button>
          )}
          <button
            type="button"
            disabled={selectedEntries.length === 0 || isImporting}
            onClick={() => handleAction('append', 'past_exam')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
            title="将本次勾选的文件导入到「往年真题 / 试卷」区域用于对比押题"
          >
            {isImporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Flame className="w-3.5 h-3.5" />
            )}
            导入为往年真题 ({selectedEntries.length})
          </button>
          {defaultRole === 'courseware' && (
            <button
              type="button"
              disabled={selectedEntries.length === 0 || isImporting}
              onClick={() => handleAction('append', 'courseware')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              {isImporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              添加到课件 ({selectedEntries.length})
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
