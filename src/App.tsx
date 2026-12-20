import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  BookOpenCheck,
  Bot,
  Brain,
  Check,
  ChevronDown,
  Download,
  FileDown,
  FileText,
  Flame,
  FolderPlus,
  GraduationCap,
  Layers,
  LayoutGrid,
  ListTree,
  Menu,
  Mic,
  CalendarClock,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Printer,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DesktopAppSettings,
  Flashcard,
  LLMConfig,
  LessonSegment,
  MasteryStatus,
  MountedFolder,
  StudyPack,
  UploadedFile,
} from './types';
import {
  DEFAULT_LLM_CONFIG,
  PROVIDER_PRESETS,
  generatePracticePackOnDemand,
  generateRecitationCoursePack,
  generateRecitationOnDemand,
  generateStudyMaterials,
  isAbortError,
  isElectronRuntime,
} from './services/llmService';
import {
  exportFlashcardsToAnkiCsv,
  exportRecitationToMarkdown,
  exportStudyPackToMarkdown,
  exportWorkspaceBackupJson,
  parseWorkspaceBackupJson,
  sanitizeDownloadFilename,
  triggerFileDownload,
} from './services/exportService';
import {
  DEFAULT_DESKTOP_SETTINGS,
  loadMountedFoldersFromIdb,
  loadStudyPacksFromIdb,
  saveMountedFoldersToIdb,
  saveStudyPacksToIdb,
} from './services/storageService';
import { parseUploadedFile } from './services/fileParser';
import { findBestSourceSlide } from './services/heatmapService';
import { createSampleStudyPack } from './data/sampleData';
import { ApiSettingsModal } from './components/ApiSettingsModal';
import { UploadWorkspace } from './components/UploadWorkspace';
import { ClassroomView } from './components/ClassroomView';
import { RecitationView } from './components/RecitationView';
import { OutlineView } from './components/OutlineView';
import { KnowledgePointsView } from './components/KnowledgePointsView';
import { MaterialsView } from './components/MaterialsView';
import { StudyPlanView } from './components/StudyPlanView';
import { ExamPredictionView } from './components/ExamPredictionView';
import { FeynmanRecallView } from './components/FeynmanRecallView';
import { WeakPointRescueView, collectWeakEntries } from './components/WeakPointRescueView';
import { SourceSplitDrawer } from './components/SourceSplitDrawer';
import { TutorChatView } from './components/TutorChatView';
import { PrintableCourseReport } from './components/PrintableCourseReport';

const STORAGE_KEY_CONFIG_META = 'studyforge_llm_config_meta_v2';
const STORAGE_KEY_SECRET_LOCAL = 'studyforge_api_key_local_v2';
const STORAGE_KEY_SECRET_SESSION = 'studyforge_api_key_session_v2';
const STORAGE_KEY_PACKS = 'studyforge_packs_v1';
const STORAGE_KEY_ACTIVE_PACK = 'studyforge_active_pack_v1';

type NavView = 'home' | 'classroom' | 'notes' | 'practice' | 'heatmap';

function createEmptyPack(index: number): StudyPack {
  const now = Date.now();
  return {
    id: `pack_${now}_${Math.random().toString(36).slice(2, 6)}`,
    title: `未命名课程 ${index}`,
    subject: '',
    studyMode: 'exam_sprint',
    customInstructions: '',
    files: [],
    materials: null,
    chatHistory: [],
    createdAt: now,
    updatedAt: now,
  };
}

function loadSavedConfig(): LLMConfig {
  try {
    const rawMeta = localStorage.getItem(STORAGE_KEY_CONFIG_META);
    const meta = rawMeta ? JSON.parse(rawMeta) : {};
    const keyStorage: LLMConfig['keyStorage'] =
      meta.keyStorage === 'safeStorage' || meta.keyStorage === 'local' || meta.keyStorage === 'session'
        ? meta.keyStorage
        : isElectronRuntime()
        ? 'safeStorage'
        : 'session';
    const apiKey =
      keyStorage === 'local'
        ? localStorage.getItem(STORAGE_KEY_SECRET_LOCAL) || ''
        : keyStorage === 'session'
        ? sessionStorage.getItem(STORAGE_KEY_SECRET_SESSION) || ''
        : '';
    return {
      ...DEFAULT_LLM_CONFIG,
      ...meta,
      keyStorage,
      apiKey,
    };
  } catch {
    return DEFAULT_LLM_CONFIG;
  }
}

function persistConfigSecurely(config: LLMConfig, allowElectronSecretWrite = false) {
  try {
    const { apiKey, ...nonSecretMeta } = config;
    localStorage.setItem(STORAGE_KEY_CONFIG_META, JSON.stringify(nonSecretMeta));
    localStorage.removeItem('studyforge_llm_config_v1');

    if (config.keyStorage === 'safeStorage') {
      localStorage.removeItem(STORAGE_KEY_SECRET_LOCAL);
      sessionStorage.removeItem(STORAGE_KEY_SECRET_SESSION);
      if (allowElectronSecretWrite && isElectronRuntime()) {
        void window.studyForgeElectron?.saveEncryptedApiKey(apiKey);
      }
    } else if (config.keyStorage === 'local') {
      sessionStorage.removeItem(STORAGE_KEY_SECRET_SESSION);
      if (apiKey) localStorage.setItem(STORAGE_KEY_SECRET_LOCAL, apiKey);
      else localStorage.removeItem(STORAGE_KEY_SECRET_LOCAL);
    } else {
      localStorage.removeItem(STORAGE_KEY_SECRET_LOCAL);
      if (apiKey) sessionStorage.setItem(STORAGE_KEY_SECRET_SESSION, apiKey);
      else sessionStorage.removeItem(STORAGE_KEY_SECRET_SESSION);
    }
  } catch {
    // ignore storage errors
  }
}

function loadSavedPacks(): StudyPack[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PACKS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return [createEmptyPack(1)];
}

function getExamDaysLeft(examDate?: string): number | null {
  if (!examDate) return null;
  const target = new Date(`${examDate}T23:59:59`);
  if (Number.isNaN(target.getTime())) return null;
  return Math.ceil((target.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

export default function App() {
  const [llmConfig, setLlmConfig] = useState<LLMConfig>(loadSavedConfig);
  const [desktopSettings, setDesktopSettings] = useState<DesktopAppSettings>(DEFAULT_DESKTOP_SETTINGS);
  const [secretsHydrated, setSecretsHydrated] = useState(() => !isElectronRuntime());
  const [packs, setPacks] = useState<StudyPack[]>(loadSavedPacks);
  const [mountedFolders, setMountedFolders] = useState<MountedFolder[]>([]);
  const [idbHydrated, setIdbHydrated] = useState(false);
  const [activePackId, setActivePackId] = useState<string>(() => {
    try {
      const savedId = localStorage.getItem(STORAGE_KEY_ACTIVE_PACK);
      if (savedId && packs.some((p) => p.id === savedId)) return savedId;
    } catch {
      // ignore
    }
    return packs[0]?.id || '';
  });

  // Flat desktop sidebar navigation + dockable right AI companion
  const [activeView, setActiveView] = useState<NavView>('home');
  const [notesSub, setNotesSub] = useState<'recitation' | 'outline' | 'knowledge'>('recitation');
  const [practiceSub, setPracticeSub] = useState<'materials' | 'rescue' | 'feynman' | 'plan'>('materials');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorExpanded, setTutorExpanded] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);

  // Global Left-Source / Right-AI Split Drawer
  const [splitDrawer, setSplitDrawer] = useState<{
    open: boolean;
    fileId: string | null;
    pageNumber: number;
    keywords: string[];
    title?: string;
  }>({ open: false, fileId: null, pageNumber: 1, keywords: [] });

  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [pendingDeletePackId, setPendingDeletePackId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Generation states (bound to generatingPackId so switching packs stays clean)
  const [generatingPackId, setGeneratingPackId] = useState<string | null>(null);
  const [genStageText, setGenStageText] = useState('');
  const [genPercent, setGenPercent] = useState(0);
  const [genError, setGenError] = useState<string | null>(null);
  const [isGeneratingPractice, setIsGeneratingPractice] = useState(false);
  const [practiceError, setPracticeError] = useState<string | null>(null);
  const [isGeneratingRecitation, setIsGeneratingRecitation] = useState(false);
  const [recitationError, setRecitationError] = useState<string | null>(null);

  // Cross-tab helpers
  const [chapterJumpFilter, setChapterJumpFilter] = useState<string>('ALL');
  const [pendingTutorPrompt, setPendingTutorPrompt] = useState<string | null>(null);

  const genAbortRef = useRef<AbortController | null>(null);
  const packsRef = useRef<StudyPack[]>(packs);
  packsRef.current = packs;
  const mountedFoldersRef = useRef<MountedFolder[]>(mountedFolders);
  mountedFoldersRef.current = mountedFolders;
  const desktopSettingsRef = useRef<DesktopAppSettings>(desktopSettings);
  desktopSettingsRef.current = desktopSettings;

  const activePack = packs.find((p) => p.id === activePackId) || packs[0];
  const isGeneratingActive = Boolean(generatingPackId && generatingPackId === activePack?.id);

  const showToast = useCallback((text: string, ok = true) => {
    setToast({ ok, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const flushPacksToStorage = useCallback((list: StudyPack[]) => {
    void saveStudyPacksToIdb(list);
    try {
      const lightweight = list.map((p) => ({
        ...p,
        files: p.files.map((f) => ({
          ...f,
          imageDataUrl: undefined,
          pageImages: undefined,
        })),
      }));
      localStorage.setItem(STORAGE_KEY_PACKS, JSON.stringify(lightweight));
    } catch {
      // ignore localStorage quota; IndexedDB has the full copy
    }
  }, []);

  // Hydrate full StudyPacks, mounted folders, desktop settings & OS encrypted API key on boot
  useEffect(() => {
    let active = true;
    (async () => {
      const electronBridge = isElectronRuntime() ? window.studyForgeElectron : undefined;
      const [idbPacks, idbFolders, loadedSettings, encryptedKeyRes] = await Promise.all([
        loadStudyPacksFromIdb(),
        loadMountedFoldersFromIdb(),
        electronBridge?.getDesktopSettings ? electronBridge.getDesktopSettings() : Promise.resolve(null),
        electronBridge?.getEncryptedApiKey ? electronBridge.getEncryptedApiKey() : Promise.resolve(null),
      ]);
      if (!active) return;

      if (loadedSettings) {
        setDesktopSettings(loadedSettings);
      }

      if (encryptedKeyRes?.apiKey) {
        setLlmConfig((prev) =>
          prev.keyStorage === 'safeStorage' && !prev.apiKey
            ? { ...prev, apiKey: encryptedKeyRes.apiKey }
            : prev
        );
      }
      setSecretsHydrated(true);

      let hydratedPacks = idbPacks;
      if (hydratedPacks && hydratedPacks.length > 0 && electronBridge?.statDiskFiles) {
        const diskPaths = Array.from(
          new Set(
            hydratedPacks
              .flatMap((p) => p.files.map((f) => f.diskPath))
              .filter((p): p is string => Boolean(p))
          )
        );
        if (diskPaths.length > 0) {
          try {
            const statsMap = await electronBridge.statDiskFiles(diskPaths);
            if (active && statsMap) {
              hydratedPacks = hydratedPacks.map((pack) => ({
                ...pack,
                files: pack.files.map((f): UploadedFile => {
                  if (!f.diskPath) return f;
                  const info = statsMap[f.diskPath];
                  if (!info || !info.exists) return { ...f, diskStatus: 'missing' };
                  if (f.mtimeMs && info.mtimeMs && Math.abs(info.mtimeMs - f.mtimeMs) > 500) {
                    return { ...f, diskStatus: 'modified' };
                  }
                  return { ...f, diskStatus: 'synced' };
                }),
              }));
            }
          } catch {
            // ignore startup stat error
          }
        }
      }

      if (!active) return;
      if (hydratedPacks && hydratedPacks.length > 0) {
        setPacks(hydratedPacks);
        let savedActiveId: string | null = null;
        try {
          savedActiveId = localStorage.getItem(STORAGE_KEY_ACTIVE_PACK);
        } catch {
          // ignore
        }
        setActivePackId((prev) => {
          if (savedActiveId && hydratedPacks.some((p) => p.id === savedActiveId)) return savedActiveId;
          return hydratedPacks.some((p) => p.id === prev) ? prev : hydratedPacks[0].id;
        });
      }
      if (idbFolders.length > 0) {
        setMountedFolders(idbFolders);
      }
      setIdbHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      if (activePack?.id) {
        localStorage.setItem(STORAGE_KEY_ACTIVE_PACK, activePack.id);
      }
    } catch {
      // ignore
    }
  }, [activePack?.id]);

  // Persist config securely
  useEffect(() => {
    persistConfigSecurely(llmConfig, secretsHydrated);
  }, [llmConfig, secretsHydrated]);

  // Debounce StudyPacks persistence
  useEffect(() => {
    if (!idbHydrated) return;
    const timer = window.setTimeout(() => {
      flushPacksToStorage(packs);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [packs, idbHydrated, flushPacksToStorage]);

  useEffect(() => {
    if (!idbHydrated) return;
    const handlePageHide = () => flushPacksToStorage(packsRef.current);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
    };
  }, [idbHydrated, flushPacksToStorage]);

  // Persist mounted folders
  useEffect(() => {
    if (!idbHydrated) return;
    void saveMountedFoldersToIdb(mountedFolders);
  }, [mountedFolders, idbHydrated]);

  const handleSaveDesktopSettings = useCallback(async (next: DesktopAppSettings) => {
    setDesktopSettings(next);
    if (isElectronRuntime() && window.studyForgeElectron?.saveDesktopSettings) {
      try {
        const saved = await window.studyForgeElectron.saveDesktopSettings(next);
        if (saved) setDesktopSettings(saved);
      } catch {
        // ignore IPC settings error
      }
    }
  }, []);

  const handleSyncDiskFile = useCallback(async (fileId: string) => {
    if (!isElectronRuntime() || !window.studyForgeElectron?.readDiskFile) return;
    let targetPackId: string | null = null;
    let targetFile: UploadedFile | null = null;
    for (const p of packsRef.current) {
      const found = p.files.find((f) => f.id === fileId);
      if (found) {
        targetPackId = p.id;
        targetFile = found;
        break;
      }
    }
    if (!targetPackId || !targetFile?.diskPath) return;

    try {
      const readRes = await window.studyForgeElectron.readDiskFile(targetFile.diskPath);
      const diskFile = new File([new Uint8Array(readRes.bytes)], readRes.name || targetFile.name, {
        lastModified: readRes.mtimeMs || Date.now(),
      });
      const reparsed = await parseUploadedFile(diskFile);
      const updatedFile: UploadedFile = {
        ...reparsed,
        id: targetFile.id,
        sourceRole: targetFile.sourceRole,
        enabled: targetFile.enabled,
        diskPath: targetFile.diskPath,
        mtimeMs: readRes.mtimeMs,
        diskStatus: 'synced',
      };
      setPacks((prev) =>
        prev.map((p) =>
          p.id === targetPackId
            ? {
                ...p,
                files: p.files.map((f) => (f.id === fileId ? updatedFile : f)),
              }
            : p
        )
      );
      showToast(`已同步最新文件「${targetFile.name}」`);
    } catch {
      setPacks((prev) =>
        prev.map((p) =>
          p.id === targetPackId
            ? {
                ...p,
                files: p.files.map((f) =>
                  f.id === fileId ? { ...f, diskStatus: 'missing' } : f
                ),
              }
            : p
        )
      );
      showToast(`原文件不可读或已移动「${targetFile.name}」`, false);
    }
  }, [showToast]);

  const handleRefreshDiskFolder = useCallback(async (folderId: string) => {
    if (!isElectronRuntime() || !window.studyForgeElectron?.scanDiskFolder) return;
    const targetFolder = mountedFoldersRef.current.find((f) => f.id === folderId);
    if (!targetFolder?.diskPath) return;
    try {
      const scanRes = await window.studyForgeElectron.scanDiskFolder({
        folderId: targetFolder.id,
        diskPath: targetFolder.diskPath,
      });
      setMountedFolders((prev) =>
        prev.map((f): MountedFolder => {
          if (f.id !== folderId) return f;
          if (scanRes.missing) {
            return { ...f, missing: true };
          }
          return {
            ...f,
            missing: false,
            recentChanges: undefined,
            entries: scanRes.entries || [],
          };
        })
      );
    } catch {
      // ignore folder scan error
    }
  }, []);

  const handleAddMountedFolders = useCallback((incoming: MountedFolder[]) => {
    setMountedFolders((prev) => {
      const next = [...prev];
      for (const folder of incoming) {
        const idx = next.findIndex((f) =>
          folder.diskPath && f.diskPath ? f.diskPath === folder.diskPath : f.name === folder.name
        );
        if (idx >= 0) next[idx] = folder;
        else next.unshift(folder);
      }
      return next;
    });
  }, []);

  const handleRemoveMountedFolder = useCallback((folderId: string) => {
    if (isElectronRuntime()) {
      void window.studyForgeElectron?.unwatchDiskFolder?.(folderId);
    }
    setMountedFolders((prev) => prev.filter((f) => f.id !== folderId));
  }, []);

  // Subscribe to real-time Electron directory watcher & Ctrl+, shortcut events
  useEffect(() => {
    if (!isElectronRuntime() || !window.studyForgeElectron) return;
    const unsubFolder = window.studyForgeElectron.onFolderChanged?.((payload) => {
      const prevFolder = mountedFoldersRef.current.find((f) => f.id === payload.folderId);
      const prevEntryDiskPathByRel = new Map<string, string>();
      for (const entry of prevFolder?.entries || []) {
        if (entry.diskPath) prevEntryDiskPathByRel.set(entry.relativePath, entry.diskPath);
      }

      const now = Date.now();
      setMountedFolders((prev) =>
        prev.map((f): MountedFolder => {
          if (f.id !== payload.folderId) return f;
          if (payload.missing) {
            return { ...f, missing: true };
          }
          return {
            ...f,
            missing: false,
            entries: payload.entries,
            recentChanges: {
              added: payload.addedPaths,
              modified: payload.modifiedPaths,
              removed: payload.removedPaths,
              updatedAt: now,
            },
          };
        })
      );

      const newEntryDiskPathByRel = new Map<string, string>();
      for (const entry of payload.entries) {
        newEntryDiskPathByRel.set(entry.relativePath, entry.diskPath);
      }
      const modifiedFullPaths = new Set(
        payload.modifiedPaths
          .map((rel) => newEntryDiskPathByRel.get(rel))
          .filter((p): p is string => Boolean(p))
      );
      const removedFullPaths = new Set(
        payload.removedPaths
          .map((rel) => prevEntryDiskPathByRel.get(rel))
          .filter((p): p is string => Boolean(p))
      );
      if (payload.missing && prevFolder?.diskPath) {
        for (const entry of prevFolder.entries) {
          if (entry.diskPath) removedFullPaths.add(entry.diskPath);
        }
      }

      if (modifiedFullPaths.size > 0 || removedFullPaths.size > 0) {
        const toAutoSyncIds: string[] = [];
        setPacks((prev) =>
          prev.map((pack) => {
            let touched = false;
            const nextFiles = pack.files.map((file): UploadedFile => {
              if (!file.diskPath) return file;
              if (removedFullPaths.has(file.diskPath)) {
                touched = true;
                return { ...file, diskStatus: 'missing' };
              }
              if (modifiedFullPaths.has(file.diskPath)) {
                touched = true;
                toAutoSyncIds.push(file.id);
                return { ...file, diskStatus: 'modified' };
              }
              return file;
            });
            return touched ? { ...pack, files: nextFiles } : pack;
          })
        );
        if (desktopSettingsRef.current.autoSyncUpdatedFiles && toAutoSyncIds.length > 0) {
          void (async () => {
            for (const fid of toAutoSyncIds) {
              await handleSyncDiskFile(fid);
            }
          })();
        }
      }
    });

    const unsubSettings = window.studyForgeElectron.onOpenSettings?.(() => {
      setApiModalOpen(true);
    });

    return () => {
      unsubFolder?.();
      unsubSettings?.();
    };
  }, [handleSyncDiskFile]);

  // Keep Electron close-guard aware of active AI generation tasks
  useEffect(() => {
    if (!isElectronRuntime()) return;
    void window.studyForgeElectron?.setBusyState?.(
      Boolean(generatingPackId) || isGeneratingPractice || isGeneratingRecitation
    );
  }, [generatingPackId, isGeneratingPractice, isGeneratingRecitation]);

  useEffect(() => {
    if (!pendingDeletePackId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingDeletePackId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingDeletePackId]);

  useEffect(() => () => genAbortRef.current?.abort(), []);

  const updatePackById = (packId: string, updater: (prev: StudyPack) => StudyPack) => {
    setPacks((prev) => prev.map((p) => (p.id === packId ? updater(p) : p)));
  };

  const updateActivePack = (updater: (prev: StudyPack) => StudyPack) => {
    updatePackById(activePack.id, updater);
  };

  const handleCreatePack = () => {
    const newPack = createEmptyPack(packs.length + 1);
    setPacks((prev) => [newPack, ...prev]);
    setActivePackId(newPack.id);
    setActiveView('home');
    setGenError(null);
    setSidebarOpen(false);
    setEditingTitle(false);
  };

  const performDeletePack = (id: string) => {
    if (packs.length <= 1) {
      const fresh = createEmptyPack(1);
      setPacks([fresh]);
      setActivePackId(fresh.id);
      setActiveView('home');
      return;
    }
    const next = packs.filter((p) => p.id !== id);
    setPacks(next);
    if (activePackId === id) {
      setActivePackId(next[0].id);
      setActiveView('home');
    }
  };

  const handleDeletePack = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const target = packs.find((p) => p.id === id);
    const isEmpty = target && target.files.length === 0 && !target.materials && target.chatHistory.length === 0;
    if (isEmpty) {
      performDeletePack(id);
      return;
    }
    setPendingDeletePackId(id);
  };

  const handleExportWorkspaceBackup = () => {
    const json = exportWorkspaceBackupJson(packs);
    const dateTag = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`StudyForge_全站备份_${dateTag}.json`, json, 'application/json;charset=utf-8');
    showToast(`已导出 ${packs.length} 个课程空间的完整备份`);
  };

  const handleImportWorkspaceBackup = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseWorkspaceBackupJson(text);
      const existingIds = new Set(packs.map((p) => p.id));
      const now = Date.now();
      const remapped = imported.map((p, idx) => {
        const id = existingIds.has(p.id) ? `${p.id}_imp_${now}_${idx}` : p.id;
        existingIds.add(id);
        return { ...p, id };
      });
      setPacks((prev) => [...remapped, ...prev]);
      setActivePackId(remapped[0].id);
      setActiveView(remapped[0].materials ? 'classroom' : 'home');
      showToast(`已成功导入 ${remapped.length} 个课程空间`);
    } catch (err: any) {
      showToast(err?.message || '导入备份失败', false);
    }
  };

  const handleLoadSample = () => {
    const existingSample = packs.find((p) => p.id.startsWith('pack_sample_'));
    if (existingSample) {
      setActivePackId(existingSample.id);
      setActiveView('classroom');
      setGenError(null);
      return;
    }
    const sample = createSampleStudyPack();
    setPacks((prev) => {
      if (prev.length === 1 && prev[0].files.length === 0 && !prev[0].materials) {
        return [sample];
      }
      return [sample, ...prev];
    });
    setActivePackId(sample.id);
    setActiveView('classroom');
    setGenError(null);
    showToast('已载入《数据库系统》示例课');
  };

  const handleStopGenerate = () => {
    genAbortRef.current?.abort();
    genAbortRef.current = null;
    setGeneratingPackId(null);
    setGenStageText('');
    setGenPercent(0);
  };

  const handleGenerate = async (mode: 'classroom' | 'recitation' | 'full' = 'classroom') => {
    const preset = PROVIDER_PRESETS.find((p) => p.id === llmConfig.providerId);
    if ((preset?.requiresKey ?? true) && !llmConfig.apiKey.trim()) {
      setApiModalOpen(true);
      setGenError('请先填写您的大模型 API Key，再开始生成。');
      return;
    }

    const targetPackId = activePack.id;
    const coursewareOnly = activePack.files.filter((f) => f.sourceRole !== 'past_exam');
    const studyMode = activePack.studyMode;
    const customInstructions = activePack.customInstructions;

    genAbortRef.current?.abort();
    const controller = new AbortController();
    genAbortRef.current = controller;

    setGeneratingPackId(targetPackId);
    setGenError(null);
    setGenPercent(10);
    setGenStageText('正在准备课件上下文...');

    try {
      const materials =
        mode === 'recitation'
          ? await generateRecitationCoursePack({
              config: llmConfig,
              files: coursewareOnly,
              studyMode,
              customInstructions,
              signal: controller.signal,
              onProgress: (text, pct) => {
                setGenStageText(text);
                setGenPercent(pct);
              },
            })
          : await generateStudyMaterials({
              config: llmConfig,
              files: coursewareOnly,
              studyMode,
              customInstructions,
              includePracticePack: mode === 'full',
              signal: controller.signal,
              onProgress: (text, pct) => {
                setGenStageText(text);
                setGenPercent(pct);
              },
            });

      updatePackById(targetPackId, (prev) => ({
        ...prev,
        materials: prev.materials?.examPrediction
          ? { ...materials, examPrediction: prev.materials.examPrediction }
          : materials,
        wrongQuizIds: [],
        feynmanWeakIds: [],
        completedDailyTasks: {},
        updatedAt: Date.now(),
      }));
      if (mode === 'recitation') {
        setActiveView('notes');
        setNotesSub('recitation');
      } else {
        setActiveView('classroom');
      }
      showToast('复习资料已生成就绪');
    } catch (err: any) {
      if (!isAbortError(err)) {
        setGenError(err?.message || '生成失败，请检查 API 配置或网络连接。');
      }
    } finally {
      if (genAbortRef.current === controller) genAbortRef.current = null;
      setGeneratingPackId((cur) => (cur === targetPackId ? null : cur));
    }
  };

  const handleGenerateRecitationOnDemand = async () => {
    const preset = PROVIDER_PRESETS.find((p) => p.id === llmConfig.providerId);
    if ((preset?.requiresKey ?? true) && !llmConfig.apiKey.trim()) {
      setApiModalOpen(true);
      setRecitationError('请先在设置中配置 API Key。');
      return;
    }
    const targetPackId = activePack.id;
    setIsGeneratingRecitation(true);
    setRecitationError(null);
    try {
      const res = await generateRecitationOnDemand({
        config: llmConfig,
        files: activePack.files.filter((f) => f.sourceRole !== 'past_exam'),
        studyMode: activePack.studyMode,
        customInstructions: activePack.customInstructions,
      });
      updatePackById(targetPackId, (prev) => {
        if (!prev.materials) return prev;
        return {
          ...prev,
          materials: {
            ...prev.materials,
            examStrategySummary: res.examStrategySummary || prev.materials.examStrategySummary,
            recitationItems: res.recitationItems,
            hasRecitationPack: true,
          },
          updatedAt: Date.now(),
        };
      });
    } catch (err: any) {
      setRecitationError(err?.message || '生成背诵手册失败，请稍后重试。');
    } finally {
      setIsGeneratingRecitation(false);
    }
  };

  const handleGeneratePracticePack = async () => {
    const preset = PROVIDER_PRESETS.find((p) => p.id === llmConfig.providerId);
    if ((preset?.requiresKey ?? true) && !llmConfig.apiKey.trim()) {
      setApiModalOpen(true);
      setPracticeError('请先在设置中配置 API Key。');
      return;
    }
    const targetPackId = activePack.id;
    setIsGeneratingPractice(true);
    setPracticeError(null);
    try {
      const packData = await generatePracticePackOnDemand({
        config: llmConfig,
        files: activePack.files.filter((f) => f.sourceRole !== 'past_exam'),
        studyMode: activePack.studyMode,
        customInstructions: activePack.customInstructions,
      });
      updatePackById(targetPackId, (prev) => {
        if (!prev.materials) return prev;
        return {
          ...prev,
          materials: {
            ...prev.materials,
            flashcards: packData.flashcards,
            quiz: packData.quiz,
            cheatSheet: packData.cheatSheet,
            hasPracticePack: true,
          },
          wrongQuizIds: [],
          updatedAt: Date.now(),
        };
      });
    } catch (err: any) {
      setPracticeError(err?.message || '生成失败，请检查 API 配置或稍后重试。');
    } finally {
      setIsGeneratingPractice(false);
    }
  };

  const handleUpdateSegment = (segmentId: string, patch: Partial<LessonSegment>) => {
    updateActivePack((prev) => {
      if (!prev.materials) return prev;
      return {
        ...prev,
        materials: {
          ...prev.materials,
          lessonSegments: (prev.materials.lessonSegments || []).map((seg) =>
            seg.id === segmentId ? { ...seg, ...patch } : seg
          ),
        },
      };
    });
  };

  const handleUpdateRecitationStatus = (itemId: string, status: MasteryStatus) => {
    updateActivePack((prev) => {
      if (!prev.materials) return prev;
      return {
        ...prev,
        materials: {
          ...prev.materials,
          recitationItems: (prev.materials.recitationItems || []).map((it) =>
            it.id === itemId ? { ...it, status } : it
          ),
        },
      };
    });
  };

  const handleUpdateMastery = (pointId: string, mastery: MasteryStatus) => {
    updateActivePack((prev) => {
      if (!prev.materials) return prev;
      return {
        ...prev,
        materials: {
          ...prev.materials,
          knowledgePoints: prev.materials.knowledgePoints.map((kp) =>
            kp.id === pointId ? { ...kp, mastery } : kp
          ),
        },
      };
    });
  };

  const handleUpdateFlashcardStatus = (cardId: string, status: Flashcard['status']) => {
    updateActivePack((prev) => {
      if (!prev.materials) return prev;
      return {
        ...prev,
        materials: {
          ...prev.materials,
          flashcards: prev.materials.flashcards.map((fc) =>
            fc.id === cardId ? { ...fc, status } : fc
          ),
        },
      };
    });
  };

  const preset = PROVIDER_PRESETS.find((p) => p.id === llmConfig.providerId);
  const apiConfigured = !(preset?.requiresKey ?? true) || Boolean(llmConfig.apiKey.trim());

  const activeCoursewareFiles = activePack.files.filter(
    (f) => f.sourceRole !== 'past_exam' && f.status === 'ready' && f.enabled
  );
  const activePastExamFiles = activePack.files.filter(
    (f) => f.sourceRole === 'past_exam' && f.status === 'ready' && f.enabled
  );

  const openSourceSplit = (
    fileId: string,
    pageNumber: number,
    keywords: string[] = [],
    title?: string
  ) => {
    setSplitDrawer({ open: true, fileId, pageNumber, keywords, title });
  };

  const openSourceForQuery = (queryText: string, title: string) => {
    const match = findBestSourceSlide(queryText, activeCoursewareFiles);
    if (!match) return;
    openSourceSplit(match.fileId, match.pageNumber, match.highlightKeywords, title);
  };

  const openTutorWithPrompt = (prompt: string) => {
    setPendingTutorPrompt(prompt);
    setTutorOpen(true);
  };

  const handleResolveWeakItem = (
    kind: 'quiz' | 'feynman' | 'recitation' | 'knowledge' | 'flashcard',
    id: string
  ) => {
    if (kind === 'quiz') {
      updateActivePack((prev) => ({
        ...prev,
        wrongQuizIds: (prev.wrongQuizIds || []).filter((x) => x !== id),
      }));
    } else if (kind === 'feynman') {
      updateActivePack((prev) => ({
        ...prev,
        feynmanWeakIds: (prev.feynmanWeakIds || []).filter((x) => x !== id),
      }));
    } else if (kind === 'recitation') {
      handleUpdateRecitationStatus(id, 'mastered');
    } else if (kind === 'knowledge') {
      handleUpdateMastery(id, 'mastered');
    } else if (kind === 'flashcard') {
      handleUpdateFlashcardStatus(id, 'known');
    }
  };

  const weakCount = collectWeakEntries(activePack).length;
  const examDaysLeft = getExamDaysLeft(activePack.examDate);

  const navItems: {
    id: NavView;
    label: string;
    Icon: React.FC<any>;
    badge?: number;
  }[] = [
    { id: 'home', label: '课程与资料', Icon: LayoutGrid },
    { id: 'classroom', label: '课堂精讲', Icon: BookOpenCheck },
    { id: 'notes', label: '背诵与提纲', Icon: Brain },
    { id: 'practice', label: '刷题与抢救', Icon: Layers, badge: weakCount },
    { id: 'heatmap', label: '真题热力图', Icon: Flame },
  ];

  const activeNavMeta = navItems.find((n) => n.id === activeView) || navItems[0];

  return (
    <div className="h-screen overflow-hidden flex bg-[#F7F6F2] text-[#1C1917]">
      {/* Hidden Backup File Input */}
      <input
        ref={backupInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportWorkspaceBackup(f);
          e.target.value = '';
        }}
      />

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-stone-900/40 lg:hidden"
        />
      )}

      {/* LEFT NAVIGATION SIDEBAR (Collapsible App Shell) */}
      <aside
        className={`no-print fixed lg:static top-0 left-0 z-40 h-full bg-white border-r border-stone-200/90 flex flex-col shrink-0 transition-all duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${sidebarCollapsed ? 'lg:w-[68px]' : 'w-64'}`}
      >
        {/* Brand + Collapse */}
        <div className="h-12 px-3.5 border-b border-stone-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
              <GraduationCap className="w-4.5 h-4.5" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight text-stone-900 truncate">
                  学脉 StudyForge
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition cursor-pointer shrink-0"
            title={sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-stone-400 hover:text-stone-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Courses Section */}
        <div className="px-2.5 pt-3 pb-2 border-b border-stone-100 shrink-0">
          {!sidebarCollapsed ? (
            <>
              <div className="px-2 pb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-stone-400">
                  我的课程 ({packs.length})
                </span>
                <button
                  type="button"
                  onClick={handleCreatePack}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  新建
                </button>
              </div>
              <div className="max-h-40 overflow-y-auto space-y-0.5 pr-0.5">
                {packs.map((p) => {
                  const active = p.id === activePack.id;
                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        setActivePackId(p.id);
                        setGenError(null);
                        setEditingTitle(false);
                        setSidebarOpen(false);
                      }}
                      className={`group px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 cursor-pointer transition ${
                        active
                          ? 'bg-indigo-50 text-indigo-900 font-semibold'
                          : 'text-stone-600 hover:bg-stone-100/80'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            active
                              ? 'bg-indigo-600'
                              : p.materials
                              ? 'bg-emerald-500'
                              : 'bg-stone-300'
                          }`}
                        />
                        <span className="text-xs truncate">{p.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeletePack(p.id, e)}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                        title="删除课程"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={handleCreatePack}
              className="w-full p-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center transition cursor-pointer"
              title="新建课程"
            >
              <FolderPlus className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Primary Learning Navigation */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
          {!sidebarCollapsed && (
            <div className="px-2 pb-1 text-[11px] font-semibold text-stone-400">
              学习空间
            </div>
          )}
          {navItems.map((item) => {
            const Icon = item.Icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setSidebarOpen(false);
                }}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center ${
                  sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                } py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-stone-900 text-white shadow-2xs'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!sidebarCollapsed && item.badge && item.badge > 0 ? (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      active ? 'bg-rose-500 text-white' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Bottom Compact Settings & Backup Entry */}
        <div className="p-2.5 border-t border-stone-100 shrink-0">
          <button
            type="button"
            onClick={() => setApiModalOpen(true)}
            title={sidebarCollapsed ? '设置与数据备份' : undefined}
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center p-2.5' : 'justify-between px-3 py-2.5'
            } rounded-xl hover:bg-stone-100 text-stone-700 transition cursor-pointer`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                <Settings className="w-4 h-4 text-stone-500" />
                <span
                  className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-white ${
                    apiConfigured ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
              </div>
              {!sidebarCollapsed && (
                <div className="text-left min-w-0">
                  <div className="text-xs font-semibold text-stone-800">设置与备份</div>
                  <div className="text-[10px] text-stone-400 truncate">
                    {apiConfigured ? `${preset?.name || '自定义'} · ${llmConfig.model}` : '未配置模型 Key'}
                  </div>
                </div>
              )}
            </div>
          </button>
        </div>
      </aside>

      {/* RIGHT WORKSPACE AREA (Single Slim Topbar + Main Canvas + Dockable AI Companion) */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Single Slim 48px Top App Bar */}
        <header className="no-print h-12 px-4 sm:px-5 bg-white/85 backdrop-blur-md border-b border-stone-200/90 flex items-center justify-between gap-3 shrink-0 z-20">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-stone-600 hover:bg-stone-100"
            >
              <Menu className="w-4.5 h-4.5" />
            </button>

            {editingTitle ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  autoFocus
                  value={activePack.title}
                  onChange={(e) =>
                    updateActivePack((prev) => ({ ...prev, title: e.target.value }))
                  }
                  onBlur={() => setEditingTitle(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'Escape') setEditingTitle(false);
                  }}
                  className="text-sm font-bold text-stone-900 bg-white border border-indigo-400 rounded-lg px-2 py-0.5 focus:outline-none max-w-[200px] sm:max-w-xs"
                />
                <button
                  type="button"
                  onClick={() => setEditingTitle(false)}
                  className="p-1 rounded text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                className="group inline-flex items-center gap-1.5 text-sm font-bold text-stone-900 hover:text-indigo-700 truncate max-w-[180px] sm:max-w-xs cursor-pointer"
                title="点击重命名课程"
              >
                <span className="truncate">{activePack.title}</span>
                <Pencil className="w-3 h-3 text-stone-300 group-hover:text-indigo-500 shrink-0" />
              </button>
            )}

            <span className="text-stone-300 hidden sm:inline">/</span>
            <span className="text-xs font-medium text-stone-500 hidden sm:inline shrink-0">
              {activeNavMeta.label}
            </span>

            {examDaysLeft !== null && (
              <span
                className={`hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                  examDaysLeft <= 3
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-stone-100 text-stone-600'
                }`}
              >
                {examDaysLeft > 0 ? `距考试 ${examDaysLeft} 天` : examDaysLeft === 0 ? '今日考试' : '考试已过'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeCoursewareFiles.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  openSourceSplit(activeCoursewareFiles[0].id, 1, [], activePack.title)
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200/80 text-stone-700 text-xs font-medium transition cursor-pointer"
                title="打开左原文 · 右精讲对照视图"
              >
                <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                <span className="hidden sm:inline">原课件</span>
              </button>
            )}

            {activePack.materials && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200/80 text-xs font-medium text-stone-700 transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">导出</span>
                  <ChevronDown className="w-3 h-3 text-stone-400" />
                </button>
                {exportMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setExportMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-1.5 w-56 bg-white border border-stone-200 rounded-xl shadow-lg py-1.5 z-20 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          const md = exportStudyPackToMarkdown(activePack);
                          triggerFileDownload(
                            `${sanitizeDownloadFilename(activePack.title)}_总复习资料.md`,
                            md,
                            'text/markdown;charset=utf-8'
                          );
                          setExportMenuOpen(false);
                          showToast('已导出总复习 Markdown');
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-stone-50 flex items-center gap-2 text-stone-700 cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5 text-indigo-600" />
                        导出总复习 Markdown (.md)
                      </button>
                      <button
                        type="button"
                        disabled={(activePack.materials.recitationItems?.length || 0) === 0}
                        onClick={() => {
                          const md = exportRecitationToMarkdown(activePack, false);
                          triggerFileDownload(
                            `${sanitizeDownloadFilename(activePack.title)}_背诵冲刺手册.md`,
                            md,
                            'text/markdown;charset=utf-8'
                          );
                          setExportMenuOpen(false);
                          showToast('已导出背诵手册 Markdown');
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-between gap-2 text-stone-700 cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Brain className="w-3.5 h-3.5 text-rose-600" />
                          导出背诵手册 (.md)
                        </span>
                        <span className="text-[10px] font-mono text-stone-400">
                          {activePack.materials.recitationItems?.length || 0}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={(activePack.materials.flashcards?.length || 0) === 0}
                        onClick={() => {
                          const csv = exportFlashcardsToAnkiCsv(activePack);
                          triggerFileDownload(
                            `${sanitizeDownloadFilename(activePack.title)}_Anki闪卡.csv`,
                            csv,
                            'text/csv;charset=utf-8'
                          );
                          setExportMenuOpen(false);
                          showToast('已导出 Anki 闪卡 CSV');
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-between gap-2 text-stone-700 cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Layers className="w-3.5 h-3.5 text-emerald-600" />
                          导出 Anki 闪卡 (.csv)
                        </span>
                        <span className="text-[10px] font-mono text-stone-400">
                          {activePack.materials.flashcards?.length || 0}
                        </span>
                      </button>
                      {isElectronRuntime() && (
                        <button
                          type="button"
                          onClick={() => {
                            setExportMenuOpen(false);
                            void window.studyForgeElectron?.exportPdfDialog?.({
                              defaultName: `${sanitizeDownloadFilename(activePack.title)}_复习资料.pdf`,
                            });
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-stone-50 flex items-center gap-2 text-stone-700 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-rose-600" />
                          另存为原生 PDF (.pdf)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setExportMenuOpen(false);
                          setTimeout(() => window.print(), 100);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-stone-50 flex items-center gap-2 text-stone-700 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-stone-600" />
                        打印预览
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Toggle Docked AI Companion Sidebar */}
            <button
              type="button"
              onClick={() => setTutorOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tutorOpen
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200/80'
              }`}
              title="展开或收起右侧 AI 私教伴读面板"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>AI 私教</span>
              {tutorOpen ? (
                <PanelRightClose className="w-3.5 h-3.5 hidden sm:inline" />
              ) : (
                <PanelRightOpen className="w-3.5 h-3.5 hidden sm:inline" />
              )}
            </button>
          </div>
        </header>

        {/* Main Body: Scrollable Center Canvas + Optional Right Docked AI Sidebar */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <main
            className={`flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 lg:p-8 ${
              activePack.materials ? 'no-print' : ''
            }`}
          >
            {activeView === 'home' && (
              <UploadWorkspace
                key={activePack.id}
                pack={activePack}
                llmConfig={llmConfig}
                mountedFolders={mountedFolders}
                isGenerating={isGeneratingActive}
                genStageText={genStageText}
                genPercent={genPercent}
                genError={genError}
                onUpdatePack={updateActivePack}
                onAddMountedFolders={handleAddMountedFolders}
                onRemoveMountedFolder={handleRemoveMountedFolder}
                onRefreshDiskFolder={(folderId) => void handleRefreshDiskFolder(folderId)}
                onSyncDiskFile={(file) => handleSyncDiskFile(file.id)}
                onGenerate={handleGenerate}
                onStopGenerate={handleStopGenerate}
                onGoToPrediction={() => setActiveView('heatmap')}
                onOpenClassroom={() => setActiveView('classroom')}
                onOpenNotes={() => setActiveView('notes')}
                onOpenPractice={() => setActiveView('practice')}
                onNotify={showToast}
                onOpenApiSettings={() => setApiModalOpen(true)}
                onLoadSample={handleLoadSample}
              />
            )}

            {activeView === 'heatmap' && (
              <ExamPredictionView
                key={activePack.id}
                pack={activePack}
                llmConfig={llmConfig}
                mountedFolders={mountedFolders}
                onAddMountedFolders={handleAddMountedFolders}
                onRemoveMountedFolder={handleRemoveMountedFolder}
                onRefreshDiskFolder={(folderId) => void handleRefreshDiskFolder(folderId)}
                onOpenSourceSplit={openSourceSplit}
                onUpdatePack={updateActivePack}
                onOpenApiSettings={() => setApiModalOpen(true)}
              />
            )}

            {activeView === 'classroom' &&
              (activePack.materials ? (
                <ClassroomView
                  key={activePack.id}
                  materials={activePack.materials}
                  llmConfig={llmConfig}
                  hasCourseware={activeCoursewareFiles.length > 0}
                  onRevealNext={() =>
                    updateActivePack((prev) => {
                      if (!prev.materials) return prev;
                      const total = prev.materials.lessonSegments?.length || 1;
                      return {
                        ...prev,
                        materials: {
                          ...prev.materials,
                          revealedSegmentCount: Math.min(
                            total,
                            (prev.materials.revealedSegmentCount || 1) + 1
                          ),
                        },
                      };
                    })
                  }
                  onRevealAll={() =>
                    updateActivePack((prev) => {
                      if (!prev.materials) return prev;
                      return {
                        ...prev,
                        materials: {
                          ...prev.materials,
                          revealedSegmentCount: prev.materials.lessonSegments?.length || 1,
                        },
                      };
                    })
                  }
                  onUpdateSegment={handleUpdateSegment}
                  onOpenSourceForQuery={openSourceForQuery}
                  onAskTutorWithContext={openTutorWithPrompt}
                  onGoToMaterials={() => {
                    setActiveView('practice');
                    setPracticeSub('materials');
                  }}
                  onOpenApiSettings={() => setApiModalOpen(true)}
                />
              ) : (
                <EmptyNeedMaterialsCard
                  uploadedCount={activeCoursewareFiles.length}
                  onGoUpload={() => setActiveView('home')}
                  onLoadSample={handleLoadSample}
                />
              ))}

            {activeView === 'notes' &&
              (activePack.materials ? (
                <div className="space-y-5">
                  <div className="max-w-5xl mx-auto flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'recitation', label: '挖空背诵手册', Icon: Brain },
                        { id: 'outline', label: '总复习提纲与脑图', Icon: ListTree },
                        { id: 'knowledge', label: '知识点卡片', Icon: BookOpen },
                      ] as const
                    ).map((item) => {
                      const Icon = item.Icon;
                      const active = notesSub === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (item.id === 'knowledge') setChapterJumpFilter('ALL');
                            setNotesSub(item.id);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                            active
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  {notesSub === 'recitation' && (
                    <RecitationView
                      key={activePack.id}
                      materials={activePack.materials}
                      isGeneratingRecitation={isGeneratingRecitation}
                      recitationError={recitationError}
                      onGenerateRecitation={handleGenerateRecitationOnDemand}
                      onUpdateStatus={handleUpdateRecitationStatus}
                      onExportRecitationMd={(clozeBlanked) => {
                        const md = exportRecitationToMarkdown(activePack, clozeBlanked);
                        triggerFileDownload(
                          `${sanitizeDownloadFilename(activePack.title)}_${clozeBlanked ? '挖空默写卷' : '背诵冲刺手册'}.md`,
                          md,
                          'text/markdown;charset=utf-8'
                        );
                        showToast('已导出背诵手册 Markdown');
                      }}
                      onAskTutor={openTutorWithPrompt}
                    />
                  )}

                  {notesSub === 'outline' && (
                    <OutlineView
                      key={activePack.id}
                      materials={activePack.materials}
                      onJumpToChapterKnowledge={(ch) => {
                        setChapterJumpFilter(ch);
                        setNotesSub('knowledge');
                      }}
                    />
                  )}

                  {notesSub === 'knowledge' && (
                    <KnowledgePointsView
                      key={activePack.id}
                      points={activePack.materials.knowledgePoints}
                      initialChapterFilter={chapterJumpFilter}
                      hasCourseware={activeCoursewareFiles.length > 0}
                      onUpdateMastery={handleUpdateMastery}
                      onOpenSourceForQuery={openSourceForQuery}
                      onAskTutor={openTutorWithPrompt}
                    />
                  )}
                </div>
              ) : (
                <EmptyNeedMaterialsCard
                  uploadedCount={activeCoursewareFiles.length}
                  onGoUpload={() => setActiveView('home')}
                  onLoadSample={handleLoadSample}
                />
              ))}

            {activeView === 'practice' &&
              (activePack.materials ? (
                <div className="space-y-5">
                  <div className="max-w-5xl mx-auto flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'materials', label: '闪卡与自测刷题', Icon: Layers },
                        { id: 'rescue', label: `错题抢救本${weakCount > 0 ? ` (${weakCount})` : ''}`, Icon: ShieldAlert },
                        { id: 'feynman', label: '费曼抽查', Icon: Mic },
                        { id: 'plan', label: '考前计划', Icon: CalendarClock },
                      ] as const
                    ).map((item) => {
                      const Icon = item.Icon;
                      const active = practiceSub === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setPracticeSub(item.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                            active
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  {practiceSub === 'materials' && (
                    <MaterialsView
                      key={activePack.id}
                      materials={activePack.materials}
                      wrongQuizIds={activePack.wrongQuizIds}
                      isGeneratingPractice={isGeneratingPractice}
                      practiceError={practiceError}
                      onGeneratePracticePack={handleGeneratePracticePack}
                      onUpdateFlashcardStatus={handleUpdateFlashcardStatus}
                      onSyncQuizResults={(wrongIds, resolvedIds) =>
                        updateActivePack((prev) => {
                          const nextWrong = new Set(prev.wrongQuizIds || []);
                          resolvedIds.forEach((id) => nextWrong.delete(id));
                          wrongIds.forEach((id) => nextWrong.add(id));
                          return { ...prev, wrongQuizIds: Array.from(nextWrong) };
                        })
                      }
                      onToggleWrongQuiz={(quizId, isWrong) =>
                        updateActivePack((prev) => {
                          const nextWrong = new Set(prev.wrongQuizIds || []);
                          if (isWrong) nextWrong.add(quizId);
                          else nextWrong.delete(quizId);
                          return { ...prev, wrongQuizIds: Array.from(nextWrong) };
                        })
                      }
                      onExportAnki={() => {
                        const csv = exportFlashcardsToAnkiCsv(activePack);
                        triggerFileDownload(
                          `${sanitizeDownloadFilename(activePack.title)}_Anki闪卡.csv`,
                          csv,
                          'text/csv;charset=utf-8'
                        );
                        showToast('已导出 Anki 闪卡 CSV');
                      }}
                    />
                  )}

                  {practiceSub === 'rescue' && (
                    <WeakPointRescueView
                      key={activePack.id}
                      pack={activePack}
                      onOpenSourceForQuery={openSourceForQuery}
                      onResolveWeakItem={handleResolveWeakItem}
                      onAskTutor={openTutorWithPrompt}
                    />
                  )}

                  {practiceSub === 'feynman' && (
                    <FeynmanRecallView
                      key={activePack.id}
                      materials={activePack.materials}
                      llmConfig={llmConfig}
                      onMarkItemMastered={(id, source) => {
                        if (source === 'recitation') handleUpdateRecitationStatus(id, 'mastered');
                        else handleUpdateMastery(id, 'mastered');
                      }}
                      onRecordFeynmanWeak={(id, isWeak) =>
                        updateActivePack((prev) => {
                          const cur = new Set(prev.feynmanWeakIds || []);
                          if (isWeak) cur.add(id);
                          else cur.delete(id);
                          return { ...prev, feynmanWeakIds: Array.from(cur) };
                        })
                      }
                      onOpenApiSettings={() => setApiModalOpen(true)}
                    />
                  )}

                  {practiceSub === 'plan' && (
                    <StudyPlanView
                      key={activePack.id}
                      pack={activePack}
                      onUpdateExamDate={(dateStr) =>
                        updateActivePack((prev) => ({
                          ...prev,
                          examDate: dateStr,
                          updatedAt: Date.now(),
                        }))
                      }
                      onToggleDailyTask={(taskKey) =>
                        updateActivePack((prev) => ({
                          ...prev,
                          completedDailyTasks: {
                            ...(prev.completedDailyTasks || {}),
                            [taskKey]: !prev.completedDailyTasks?.[taskKey],
                          },
                        }))
                      }
                      onJumpToRecitation={() => {
                        setActiveView('notes');
                        setNotesSub('recitation');
                      }}
                      onJumpToFeynman={() => setPracticeSub('feynman')}
                    />
                  )}
                </div>
              ) : (
                <EmptyNeedMaterialsCard
                  uploadedCount={activeCoursewareFiles.length}
                  onGoUpload={() => setActiveView('home')}
                  onLoadSample={handleLoadSample}
                />
              ))}
          </main>

          {/* RIGHT DOCKED AI COMPANION SIDEBAR */}
          {tutorOpen && (
            <aside
              className={`no-print fixed md:static inset-y-0 right-0 z-40 h-full bg-white border-l border-stone-200 shadow-xl md:shadow-none shrink-0 transition-all duration-200 ${
                tutorExpanded ? 'w-full sm:w-[540px]' : 'w-full sm:w-[380px] xl:w-[420px]'
              }`}
            >
              <TutorChatView
                key={activePack.id}
                pack={activePack}
                llmConfig={llmConfig}
                pendingPrompt={pendingTutorPrompt}
                onConsumePendingPrompt={() => setPendingTutorPrompt(null)}
                onUpdateChat={(messages) =>
                  updateActivePack((prev) => ({
                    ...prev,
                    chatHistory: messages,
                    updatedAt: Date.now(),
                  }))
                }
                onOpenApiSettings={() => setApiModalOpen(true)}
                docked
                expanded={tutorExpanded}
                onToggleExpand={() => setTutorExpanded((v) => !v)}
                onClose={() => setTutorOpen(false)}
              />
            </aside>
          )}
        </div>

        {/* Full-Course Print Dossier */}
        {activePack.materials && <PrintableCourseReport pack={activePack} />}
      </div>

      {/* Global Floating Toast */}
      {toast && (
        <div
          className={`no-print fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl shadow-lg text-xs font-medium border flex items-center gap-2 ${
            toast.ok
              ? 'bg-stone-900 text-white border-stone-800'
              : 'bg-rose-600 text-white border-rose-700'
          }`}
        >
          <span>{toast.text}</span>
        </div>
      )}

      {/* Delete Pack Confirmation Modal */}
      {pendingDeletePackId && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4">
          <div className="bg-white border border-stone-200 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-4.5 h-4.5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-stone-900">确认删除该课程空间？</h3>
                <p className="text-xs text-stone-600 leading-relaxed">
                  即将删除「
                  <strong>
                    {packs.find((p) => p.id === pendingDeletePackId)?.title || '未命名课程'}
                  </strong>
                  」及其包含的所有上传课件、复习笔记、错题记录与私教对话，此操作无法撤销。
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDeletePackId(null)}
                className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = pendingDeletePackId;
                  setPendingDeletePackId(null);
                  if (id) performDeletePack(id);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Left-Source / Right-AI Split Reader */}
      <SourceSplitDrawer
        open={splitDrawer.open}
        coursewareFiles={activeCoursewareFiles}
        pastExamFiles={activePastExamFiles}
        initialFileId={splitDrawer.fileId}
        initialPageNumber={splitDrawer.pageNumber}
        highlightKeywords={splitDrawer.keywords}
        contextTitle={splitDrawer.title}
        llmConfig={llmConfig}
        onClose={() => setSplitDrawer((prev) => ({ ...prev, open: false }))}
        onOpenApiSettings={() => setApiModalOpen(true)}
      />

      {/* API Settings, Network, Storage & Backup Modal */}
      <ApiSettingsModal
        open={apiModalOpen}
        config={llmConfig}
        desktopSettings={desktopSettings}
        onSave={setLlmConfig}
        onSaveDesktopSettings={(next) => void handleSaveDesktopSettings(next)}
        onExportBackup={handleExportWorkspaceBackup}
        onImportBackupClick={() => backupInputRef.current?.click()}
        onClose={() => setApiModalOpen(false)}
      />
    </div>
  );
}

const EmptyNeedMaterialsCard: React.FC<{
  uploadedCount: number;
  onGoUpload: () => void;
  onLoadSample: () => void;
}> = ({ uploadedCount, onGoUpload, onLoadSample }) => (
  <div className="max-w-lg mx-auto my-12 bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-4 shadow-2xs">
    <Sparkles className="w-8 h-8 text-indigo-500 mx-auto" />
    <h3 className="text-base font-bold text-stone-900">
      {uploadedCount > 0 ? `已导入 ${uploadedCount} 份课件，点击生成即可开启` : '当前课程尚未备课'}
    </h3>
    <p className="text-xs text-stone-500 leading-relaxed">
      {uploadedCount > 0
        ? '前往「课程与资料」选择学习方式并点击生成，即可解锁课堂精讲、背诵手册与刷题模块。'
        : '前往「课程与资料」导入课件后生成学习资料；你也可以先载入《数据库系统》示例课体验完整功能。'}
    </p>
    <div className="flex justify-center gap-2.5">
      <button
        type="button"
        onClick={onGoUpload}
        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
      >
        {uploadedCount > 0 ? '前往生成资料' : '前往课程与资料'}
      </button>
      <button
        type="button"
        onClick={onLoadSample}
        className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold cursor-pointer"
      >
        载入示例课程
      </button>
    </div>
  </div>
);
