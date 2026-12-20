import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  BookOpenCheck,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  ExternalLink,
  Eye,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Flame,
  FolderUp,
  GraduationCap,
  Layers,
  Loader2,
  Presentation,
  Radar,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  UploadCloud,
  Wand2,
  X,
} from 'lucide-react';
import type {
  FileKind,
  FolderFileEntry,
  LLMConfig,
  MountedFolder,
  StudyMode,
  StudyPack,
  UploadedFile,
} from '../types';
import { formatFileSize, parseUploadedFile } from '../services/fileParser';
import {
  buildMountedFolderFromFiles,
  extractDroppedItems,
  readFolderEntryAsFile,
} from '../services/folderService';
import {
  PROVIDER_PRESETS,
  STUDY_MODE_META,
  isElectronRuntime,
  isVisionModelSupported,
} from '../services/llmService';
import { FolderBrowserPanel } from './FolderBrowserPanel';

interface Props {
  pack: StudyPack;
  llmConfig: LLMConfig;
  mountedFolders: MountedFolder[];
  isGenerating: boolean;
  genStageText: string;
  genPercent: number;
  genError: string | null;
  onUpdatePack: (updater: (prev: StudyPack) => StudyPack) => void;
  onAddMountedFolders: (folders: MountedFolder[]) => void;
  onRemoveMountedFolder: (folderId: string) => void;
  onRefreshDiskFolder?: (folderId: string) => void;
  onSyncDiskFile?: (file: UploadedFile) => Promise<void>;
  onGenerate: (mode: 'classroom' | 'recitation' | 'full') => void;
  onStopGenerate?: () => void;
  onGoToPrediction?: () => void;
  onOpenClassroom?: () => void;
  onOpenNotes?: () => void;
  onOpenPractice?: () => void;
  onNotify?: (text: string, ok?: boolean) => void;
  onOpenApiSettings: () => void;
  onLoadSample: () => void;
}

const FILE_KIND_META: Record<FileKind, { label: string; color: string; Icon: React.FC<any> }> = {
  pdf: { label: 'PDF', color: 'bg-rose-50 text-rose-700 border-rose-200', Icon: FileText },
  docx: { label: 'DOCX', color: 'bg-blue-50 text-blue-700 border-blue-200', Icon: FileText },
  pptx: { label: 'PPTX', color: 'bg-amber-50 text-amber-700 border-amber-200', Icon: Presentation },
  markdown: { label: 'MD', color: 'bg-purple-50 text-purple-700 border-purple-200', Icon: FileCode2 },
  text: { label: 'TXT', color: 'bg-stone-100 text-stone-700 border-stone-200', Icon: FileSpreadsheet },
  image: { label: '图片', color: 'bg-emerald-50 text-emerald-700 border-emerald-200', Icon: FileImage },
  other: { label: '文档', color: 'bg-stone-100 text-stone-700 border-stone-200', Icon: FileText },
};

export const UploadWorkspace: React.FC<Props> = ({
  pack,
  llmConfig,
  mountedFolders,
  isGenerating,
  genStageText,
  genPercent,
  genError,
  onUpdatePack,
  onAddMountedFolders,
  onRemoveMountedFolder,
  onRefreshDiskFolder,
  onSyncDiskFile,
  onGenerate,
  onStopGenerate,
  onGoToPrediction,
  onOpenClassroom,
  onOpenNotes,
  onOpenPractice,
  onNotify,
  onOpenApiSettings,
  onLoadSample,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const pastExamInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [parsingCount, setParsingCount] = useState(0);
  const [previewFile, setPreviewFile] = useState<UploadedFile | null>(null);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteContent, setPasteContent] = useState('');
  const [selectedGoal, setSelectedGoal] = useState<'classroom' | 'recitation'>('classroom');
  const [includePracticeWithClassroom, setIncludePracticeWithClassroom] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [libraryTab, setLibraryTab] = useState<'courseware' | 'past_exam'>('courseware');

  useEffect(() => {
    if (!previewFile && !showPasteModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewFile) setPreviewFile(null);
        else if (showPasteModal) setShowPasteModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewFile, showPasteModal]);

  const handleFiles = async (
    fileList: FileList | File[],
    role: 'courseware' | 'past_exam' = 'courseware'
  ) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    setParsingCount((c) => c + incoming.length);

    const parsedResults: UploadedFile[] = [];
    for (const file of incoming) {
      const parsed = await parseUploadedFile(file);
      parsed.sourceRole = role;
      parsedResults.push(parsed);
      setParsingCount((c) => Math.max(0, c - 1));
    }

    onUpdatePack((prev) => {
      const sameRoleKeys = new Set(
        prev.files
          .filter((f) => (f.sourceRole || 'courseware') === role)
          .map((f) => `${f.relativePath || f.name}::${f.size}`)
      );
      const deduped = parsedResults.filter((f) => {
        const key = `${f.relativePath || f.name}::${f.size}`;
        if (sameRoleKeys.has(key)) return false;
        sameRoleKeys.add(key);
        return true;
      });
      if (deduped.length === 0) return prev;
      return {
        ...prev,
        files: [...prev.files, ...deduped],
        updatedAt: Date.now(),
      };
    });

    if (role === 'past_exam') setLibraryTab('past_exam');
  };

  const handleFolderSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const mounted = buildMountedFolderFromFiles(Array.from(fileList));
    if (mounted) {
      onAddMountedFolders([mounted]);
    }
  };

  const handleDropItems = async (dataTransfer: DataTransfer) => {
    const { folders, looseFiles } = await extractDroppedItems(dataTransfer);
    if (folders.length > 0) {
      onAddMountedFolders(folders);
    }
    if (looseFiles.length > 0) {
      await handleFiles(looseFiles, 'courseware');
    }
  };

  const handlePickFolderSmart = async () => {
    if (isElectronRuntime() && window.studyForgeElectron?.pickDiskFolder) {
      const res = await window.studyForgeElectron.pickDiskFolder();
      if (!res.canceled && res.folder) {
        onAddMountedFolders([res.folder]);
      }
      return;
    }
    folderInputRef.current?.click();
  };

  const handleImportFromFolder = async (
    entries: FolderFileEntry[],
    mode: 'append' | 'replace',
    role: 'courseware' | 'past_exam' = 'courseware'
  ) => {
    if (entries.length === 0) return;
    setParsingCount((c) => c + entries.length);

    const parsedResults: UploadedFile[] = [];
    for (const entry of entries) {
      try {
        const rawFile = await readFolderEntryAsFile(entry);
        const parsed = await parseUploadedFile(rawFile);
        parsed.relativePath = entry.relativePath;
        parsed.diskPath = entry.diskPath;
        parsed.mtimeMs = entry.mtimeMs;
        parsed.diskStatus = entry.diskPath ? 'synced' : undefined;
        parsed.sourceRole = role;
        parsedResults.push(parsed);
      } catch (err: any) {
        parsedResults.push({
          id: `file_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name: entry.name,
          relativePath: entry.relativePath,
          diskPath: entry.diskPath,
          sourceRole: role,
          size: entry.size,
          kind: entry.kind,
          status: 'error',
          errorMessage: err?.message || '读取磁盘文件失败',
          extractedText: '',
          charCount: 0,
          enabled: false,
          addedAt: Date.now(),
        });
      } finally {
        setParsingCount((c) => Math.max(0, c - 1));
      }
    }

    onUpdatePack((prev) => {
      const existingPastExams = prev.files.filter((f) => f.sourceRole === 'past_exam');
      const existingCourseware = prev.files.filter((f) => f.sourceRole !== 'past_exam');

      if (role === 'past_exam') {
        const existingKeys = new Set(existingPastExams.map((f) => f.relativePath || f.name));
        const deduped = parsedResults.filter((f) => !existingKeys.has(f.relativePath || f.name));
        return {
          ...prev,
          files: [...existingCourseware, ...existingPastExams, ...deduped],
          updatedAt: Date.now(),
        };
      }

      if (mode === 'replace') {
        return {
          ...prev,
          files: [...parsedResults, ...existingPastExams],
          updatedAt: Date.now(),
        };
      }
      const existingKeys = new Set(existingCourseware.map((f) => f.relativePath || f.name));
      const deduped = parsedResults.filter((f) => !existingKeys.has(f.relativePath || f.name));
      return {
        ...prev,
        files: [...existingCourseware, ...deduped, ...existingPastExams],
        updatedAt: Date.now(),
      };
    });

    if (role === 'past_exam') setLibraryTab('past_exam');
  };

  const handleAddPastedNote = () => {
    if (!pasteContent.trim()) return;
    const title = pasteTitle.trim() || `粘贴讲义_${new Date().toLocaleTimeString('zh-CN', { hour12: false })}.md`;
    const newFile: UploadedFile = {
      id: `paste_${Date.now()}`,
      name: title,
      sourceRole: 'courseware',
      size: new Blob([pasteContent]).size,
      kind: 'markdown',
      status: 'ready',
      extractedText: pasteContent.trim(),
      charCount: pasteContent.trim().length,
      enabled: true,
      addedAt: Date.now(),
    };
    onUpdatePack((prev) => ({
      ...prev,
      files: [...prev.files, newFile],
      updatedAt: Date.now(),
    }));
    setPasteTitle('');
    setPasteContent('');
    setShowPasteModal(false);
    setLibraryTab('courseware');
  };

  const handleOpenNative = async (diskPath: string) => {
    const res = await window.studyForgeElectron?.openDiskFileNative?.(diskPath);
    if (res && onNotify) {
      onNotify(res.message, res.ok);
    }
  };

  const coursewareFiles = pack.files.filter((f) => f.sourceRole !== 'past_exam');
  const pastExamFiles = pack.files.filter((f) => f.sourceRole === 'past_exam');
  const enabledFiles = coursewareFiles.filter((f) => f.enabled && f.status === 'ready');
  const validPastExams = pastExamFiles.filter((f) => f.enabled && f.status === 'ready');
  const preset = PROVIDER_PRESETS.find((p) => p.id === llmConfig.providerId);
  const apiReady = !(preset?.requiresKey ?? true) || Boolean(llmConfig.apiKey.trim());
  const readyCourseware = coursewareFiles.filter((f) => f.status === 'ready');
  const allReadySelected = readyCourseware.length > 0 && readyCourseware.every((f) => f.enabled);

  // Only warn about vision model if an image/scanned PDF lacks local OCR fallback text
  const hasVisionOnlyFiles = [...enabledFiles, ...validPastExams].some(
    (f) => (f.kind === 'image' || f.isScannedPdf) && !/本机(?:离线)?\s*OCR/.test(f.extractedText || '')
  );
  const visionSupported = isVisionModelSupported(llmConfig);

  const isBlankWorkspace =
    pack.files.length === 0 && !pack.materials && mountedFolders.length === 0 && parsingCount === 0;

  const materials = pack.materials;
  const kpTotal = materials?.knowledgePoints.length || 0;
  const kpMastered = materials?.knowledgePoints.filter((k) => k.mastery === 'mastered').length || 0;
  const recTotal = materials?.recitationItems?.length || 0;
  const recMastered = materials?.recitationItems?.filter((r) => r.status === 'mastered').length || 0;
  const fcTotal = materials?.flashcards.length || 0;
  const fcKnown = materials?.flashcards.filter((f) => f.status === 'known').length || 0;
  const segTotal = materials?.lessonSegments?.length || 0;
  const segRevealed = Math.min(materials?.revealedSegmentCount || 1, Math.max(1, segTotal));

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Hidden File Inputs */}
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.pptx,.md,.markdown,.txt,.csv,.json,.tex,.html,.png,.jpg,.jpeg,.webp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleFiles(e.target.files, 'courseware');
          e.target.value = '';
        }}
      />
      <input
        ref={pastExamInputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.pptx,.md,.markdown,.txt,.png,.jpg,.jpeg,.webp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleFiles(e.target.files, 'past_exam');
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          handleFolderSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {/* SERENE EMPTY WELCOME DESK */}
      {isBlankWorkspace ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer) void handleDropItems(e.dataTransfer);
          }}
          className={`mt-6 rounded-3xl border bg-white p-8 sm:p-10 text-center space-y-7 shadow-2xs transition ${
            dragOver ? 'border-indigo-500 ring-4 ring-indigo-500/10 bg-indigo-50/20' : 'border-stone-200'
          }`}
        >
          <div className="space-y-2.5 max-w-lg mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
              <GraduationCap className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-stone-900 tracking-tight">
              开始「{pack.title}」的学习
            </h2>
            <p className="text-sm text-stone-500 leading-relaxed">
              放入课件或课堂讲义，帮你拆解重难点、整理背诵手册并随时伴读答疑。支持直接拖入文件或整个课程文件夹。
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl mx-auto text-left">
            <div className="p-5 rounded-2xl border border-stone-200 hover:border-indigo-300 bg-stone-50/50 hover:bg-indigo-50/30 transition space-y-3">
              <div className="w-9 h-9 rounded-xl bg-stone-900 text-white flex items-center justify-center">
                <UploadCloud className="w-4.5 h-4.5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-stone-900">导入你的课程资料</h3>
                <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                  支持 PDF、PPTX、Word、Markdown 与课件截图
                </p>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
                >
                  选择课件文件
                </button>
                <button
                  type="button"
                  onClick={() => void handlePickFolderSmart()}
                  className="px-3.5 py-2 rounded-xl bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 text-xs font-semibold transition cursor-pointer"
                >
                  {isElectronRuntime() ? '选择文件夹' : '上传文件夹'}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onLoadSample}
              className="p-5 rounded-2xl border border-stone-200 hover:border-indigo-300 bg-white hover:bg-indigo-50/20 transition text-left space-y-3 cursor-pointer group"
            >
              <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                <Wand2 className="w-4.5 h-4.5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-stone-900 flex items-center justify-between">
                  体验《数据库系统》示例课
                  <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition" />
                </h3>
                <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                  无需配置模型 Key，立即预览完整精讲课堂、背诵手册与刷题体验
                </p>
              </div>
              <div className="text-xs font-semibold text-indigo-600 pt-1">点击一键载入示例 →</div>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-stone-500 pt-1">
            <button
              type="button"
              onClick={() => setShowPasteModal(true)}
              className="inline-flex items-center gap-1.5 hover:text-stone-900 cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              直接粘贴笔记文字
            </button>
            <span className="text-stone-300">·</span>
            <button
              type="button"
              onClick={() => pastExamInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 hover:text-rose-700 cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5 text-rose-500" />
              导入往年真题 / 试卷
            </button>
            {!apiReady && (
              <>
                <span className="text-stone-300">·</span>
                <button
                  type="button"
                  onClick={onOpenApiSettings}
                  className="text-indigo-600 hover:underline font-medium cursor-pointer"
                >
                  配置 AI 模型
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* COURSE STUDY OVERVIEW (when materials exist) */}
          {materials && (
            <section className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-indigo-600">学习概览</span>
                    <span className="text-xs text-stone-300">·</span>
                    <span className="text-xs text-stone-400">
                      {materials.modelUsed} · 约 {materials.totalEstimatedHours} 小时内容
                    </span>
                  </div>
                  <p className="text-sm text-stone-700 leading-relaxed line-clamp-2">
                    {materials.courseOverview}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  {onOpenClassroom && (
                    <button
                      type="button"
                      onClick={onOpenClassroom}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      <BookOpenCheck className="w-3.5 h-3.5" />
                      进入课堂精讲
                    </button>
                  )}
                  {onOpenNotes && (
                    <button
                      type="button"
                      onClick={onOpenNotes}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-stone-800 text-xs font-semibold transition cursor-pointer"
                    >
                      <Brain className="w-3.5 h-3.5 text-rose-600" />
                      背诵手册
                    </button>
                  )}
                  {onOpenPractice && (
                    <button
                      type="button"
                      onClick={onOpenPractice}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-stone-800 text-xs font-semibold transition cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-emerald-600" />
                      刷题巩固
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200/70">
                  <div className="text-[11px] text-stone-500">精讲进度</div>
                  <div className="text-base font-bold text-stone-900 mt-0.5 font-mono">
                    {segTotal > 0 ? `${segRevealed} / ${segTotal}` : '—'}
                  </div>
                </div>
                <div className="px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200/70">
                  <div className="text-[11px] text-stone-500">背诵掌握</div>
                  <div className="text-base font-bold text-stone-900 mt-0.5 font-mono">
                    {recTotal > 0 ? `${recMastered} / ${recTotal}` : '待生成'}
                  </div>
                </div>
                <div className="px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200/70">
                  <div className="text-[11px] text-stone-500">核心知识点</div>
                  <div className="text-base font-bold text-stone-900 mt-0.5 font-mono">
                    {kpTotal > 0 ? `${kpMastered} / ${kpTotal}` : '—'}
                  </div>
                </div>
                <div className="px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200/70">
                  <div className="text-[11px] text-stone-500">记忆闪卡</div>
                  <div className="text-base font-bold text-stone-900 mt-0.5 font-mono">
                    {fcTotal > 0 ? `${fcKnown} / ${fcTotal}` : '按需生成'}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* COURSE LIBRARY */}
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer) void handleDropItems(e.dataTransfer);
            }}
            className={`bg-white border rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs transition ${
              dragOver ? 'border-indigo-500 ring-2 ring-indigo-500/15' : 'border-stone-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-stone-900">课程资料库</h3>
                <div className="inline-flex p-0.5 rounded-lg bg-stone-100 text-xs">
                  <button
                    type="button"
                    onClick={() => setLibraryTab('courseware')}
                    className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                      libraryTab === 'courseware'
                        ? 'bg-white text-stone-900 shadow-2xs'
                        : 'text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    课件讲义 ({coursewareFiles.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibraryTab('past_exam')}
                    className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                      libraryTab === 'past_exam'
                        ? 'bg-white text-rose-700 shadow-2xs'
                        : 'text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    往年真题 ({pastExamFiles.length})
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {parsingCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-indigo-700 font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    正在读取 {parsingCount} 份...
                  </span>
                )}
                {libraryTab === 'courseware' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handlePickFolderSmart()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-stone-800 text-xs font-medium transition cursor-pointer"
                    >
                      <FolderUp className="w-3.5 h-3.5" />
                      {isElectronRuntime() ? '添加文件夹' : '上传文件夹'}
                    </button>
                    <button
                      type="button"
                      onClick={() => inputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium transition cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      添加课件
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPasteModal(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-stone-500 hover:text-stone-900 hover:bg-stone-100 text-xs font-medium transition cursor-pointer"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      粘贴文字
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => pastExamInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition cursor-pointer"
                    >
                      <Flame className="w-3.5 h-3.5" />
                      添加真题试卷
                    </button>
                    {validPastExams.length > 0 && enabledFiles.length > 0 && onGoToPrediction && (
                      <button
                        type="button"
                        onClick={onGoToPrediction}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium transition cursor-pointer"
                      >
                        <Radar className="w-3.5 h-3.5 text-amber-300" />
                        查看考点热力图 →
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Mounted Folder Browser */}
            {libraryTab === 'courseware' && mountedFolders.length > 0 && (
              <FolderBrowserPanel
                folders={mountedFolders}
                importedFiles={coursewareFiles}
                isImporting={parsingCount > 0}
                onImportSelected={handleImportFromFolder}
                onAddFolderClick={() => void handlePickFolderSmart()}
                onRemoveFolder={onRemoveMountedFolder}
                onRefreshDiskFolder={onRefreshDiskFolder}
              />
            )}

            {/* Courseware File List */}
            {libraryTab === 'courseware' &&
              (coursewareFiles.length > 0 ? (
                <div className="border border-stone-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2 bg-stone-50 border-b border-stone-100 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {readyCourseware.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdatePack((prev) => ({
                              ...prev,
                              files: prev.files.map((f) =>
                                f.sourceRole !== 'past_exam' && f.status === 'ready'
                                  ? { ...f, enabled: !allReadySelected }
                                  : f
                              ),
                            }))
                          }
                          className="text-indigo-600 hover:underline font-medium cursor-pointer shrink-0"
                        >
                          {allReadySelected ? '取消全选' : '全选'}
                        </button>
                      )}
                      <span className="text-stone-600 truncate">
                        已启用 {enabledFiles.length} / {coursewareFiles.length} 份课件
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePack((prev) => ({
                          ...prev,
                          files: prev.files.filter((f) => f.sourceRole === 'past_exam'),
                          updatedAt: Date.now(),
                        }))
                      }
                      className="text-stone-400 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      清空课件
                    </button>
                  </div>
                  <div className="divide-y divide-stone-100 max-h-64 overflow-y-auto">
                    {coursewareFiles.map((file) => {
                      const meta = FILE_KIND_META[file.kind];
                      const Icon = meta.Icon;
                      return (
                        <div
                          key={file.id}
                          className={`px-4 py-2.5 flex items-start sm:items-center justify-between gap-3 text-xs ${
                            file.status === 'error' ? 'bg-rose-50/40' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={file.enabled}
                              disabled={file.status !== 'ready'}
                              onChange={(e) =>
                                onUpdatePack((prev) => ({
                                  ...prev,
                                  files: prev.files.map((f) =>
                                    f.id === file.id ? { ...f, enabled: e.target.checked } : f
                                  ),
                                }))
                              }
                              className="mt-0.5 rounded accent-indigo-600 cursor-pointer shrink-0"
                            />
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 ${meta.color}`}
                            >
                              <Icon className="w-3 h-3" />
                              {meta.label}
                            </span>
                            <div className="min-w-0 space-y-0.5">
                              <div className="font-medium text-stone-900 truncate">{file.name}</div>
                              <div className="text-[11px] text-stone-400 flex flex-wrap items-center gap-1.5">
                                <span>{formatFileSize(file.size)}</span>
                                {file.pageCount && <span>· {file.pageCount} 页</span>}
                                {file.status === 'ready' ? (
                                  <span className="text-emerald-600 inline-flex items-center gap-0.5">
                                    <CheckCircle2 className="w-3 h-3" /> 可用
                                  </span>
                                ) : (
                                  <span className="text-rose-600 font-medium inline-flex items-center gap-0.5">
                                    <AlertCircle className="w-3 h-3" /> {file.errorMessage}
                                  </span>
                                )}
                                {file.diskStatus === 'modified' && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                                    磁盘有更新
                                  </span>
                                )}
                                {file.diskStatus === 'missing' && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold">
                                    原文件缺失
                                  </span>
                                )}
                              </div>
                              {file.warningMessage && (
                                <div className="text-[11px] text-amber-800 inline-flex items-start gap-1">
                                  <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0 mt-0.5" />
                                  <span>{file.warningMessage}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {file.diskStatus === 'modified' && onSyncDiskFile && (
                              <button
                                type="button"
                                onClick={() => void onSyncDiskFile(file)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-semibold cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                同步
                              </button>
                            )}
                            {file.diskPath && isElectronRuntime() && (
                              <button
                                type="button"
                                onClick={() => void handleOpenNative(file.diskPath!)}
                                className="p-1.5 rounded-lg text-stone-500 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                title="用本机 WPS / 默认程序打开原件"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {file.status === 'ready' && (
                              <button
                                type="button"
                                onClick={() => setPreviewFile(file)}
                                className="p-1.5 rounded-lg text-stone-500 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                                title="预览"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onUpdatePack((prev) => ({
                                  ...prev,
                                  files: prev.files.map((f) =>
                                    f.id === file.id ? { ...f, sourceRole: 'past_exam' } : f
                                  ),
                                }))
                              }
                              className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="移至「往年真题」"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdatePack((prev) => ({
                                  ...prev,
                                  files: prev.files.filter((f) => f.id !== file.id),
                                }))
                              }
                              className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="移除"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-stone-400 border border-dashed border-stone-200 rounded-xl">
                  {mountedFolders.length > 0
                    ? '请在上方文件夹列表中勾选需要导入的章节文件'
                    : '暂无课件，点击右上角「添加课件」或直接拖入文件'}
                </div>
              ))}

            {/* Past Exam List */}
            {libraryTab === 'past_exam' &&
              (pastExamFiles.length > 0 ? (
                <div className="border border-rose-200/70 rounded-xl overflow-hidden divide-y divide-stone-100">
                  {pastExamFiles.map((file) => (
                    <div
                      key={file.id}
                      className={`px-4 py-2.5 flex items-start sm:items-center justify-between gap-3 text-xs ${
                        file.status === 'error' ? 'bg-rose-50/50' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={file.enabled}
                          disabled={file.status !== 'ready'}
                          onChange={(e) =>
                            onUpdatePack((prev) => ({
                              ...prev,
                              files: prev.files.map((f) =>
                                f.id === file.id ? { ...f, enabled: e.target.checked } : f
                              ),
                            }))
                          }
                          className="mt-0.5 rounded accent-rose-600 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-stone-900 truncate">{file.name}</span>
                            <span className="text-[11px] text-stone-400">{formatFileSize(file.size)}</span>
                            {file.status === 'ready' ? (
                              <span className="text-[11px] text-emerald-600">可用</span>
                            ) : (
                              <span className="text-[11px] text-rose-600 font-medium">{file.errorMessage}</span>
                            )}
                          </div>
                          {file.warningMessage && (
                            <div className="text-[11px] text-amber-800 inline-flex items-start gap-1">
                              <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0 mt-0.5" />
                              <span>{file.warningMessage}</span>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {file.diskPath && isElectronRuntime() && (
                          <button
                            type="button"
                            onClick={() => void handleOpenNative(file.diskPath!)}
                            className="p-1.5 rounded-lg text-stone-500 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            title="打开原件"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {file.status === 'ready' && (
                          <button
                            type="button"
                            onClick={() => setPreviewFile(file)}
                            className="p-1.5 rounded-lg text-stone-500 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                            title="预览"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onUpdatePack((prev) => ({
                              ...prev,
                              files: prev.files.map((f) =>
                                f.id === file.id ? { ...f, sourceRole: 'courseware' } : f
                              ),
                            }))
                          }
                          className="p-1.5 rounded-lg text-stone-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                          title="移至「课件讲义」"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdatePack((prev) => ({
                              ...prev,
                              files: prev.files.filter((f) => f.id !== file.id),
                            }))
                          }
                          className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="移除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-stone-400 border border-dashed border-stone-200 rounded-xl">
                  上传往年试卷后，无需消耗 Token 即可在左侧「真题热力图」匹配高频考点课件页码
                </div>
              ))}
          </section>

          {/* AI STUDY PREPARATION CARD */}
          {enabledFiles.length > 0 && (
            <section className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-stone-900">
                    {materials ? '基于当前课件重新备课' : '生成你的专属复习资料'}
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    选择适合当前节奏的学习方式，生成后可随时在左侧切换课堂、背诵与刷题
                  </p>
                </div>
                {!apiReady && (
                  <button
                    type="button"
                    onClick={onOpenApiSettings}
                    className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-3 py-1.5 rounded-xl hover:bg-indigo-100 cursor-pointer"
                  >
                    去配置 AI 模型 →
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedGoal('classroom')}
                  className={`text-left p-4 rounded-xl border transition cursor-pointer ${
                    selectedGoal === 'classroom'
                      ? 'border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-600/15'
                      : 'border-stone-200 hover:border-stone-300 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
                    <BookOpenCheck className="w-4 h-4 text-indigo-600" />
                    互动精讲课堂
                  </div>
                  <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                    逐段老师口语讲解 + 随堂思考题，适合边看边学懂
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedGoal('recitation')}
                  className={`text-left p-4 rounded-xl border transition cursor-pointer ${
                    selectedGoal === 'recitation'
                      ? 'border-rose-600 bg-rose-50/60 ring-2 ring-rose-600/15'
                      : 'border-stone-200 hover:border-stone-300 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
                    <Brain className="w-4 h-4 text-rose-600" />
                    考前背诵手册
                  </div>
                  <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                    直击高频大题 + 记忆口诀 + 挖空默写，适合冲刺背诵
                  </p>
                </button>
              </div>

              <div className="space-y-3">
                {selectedGoal === 'classroom' && (
                  <label className="flex items-center gap-2 text-xs text-stone-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includePracticeWithClassroom}
                      onChange={(e) => setIncludePracticeWithClassroom(e.target.checked)}
                      className="rounded accent-indigo-600"
                    />
                    <span>同时生成记忆闪卡、自测题与速记表（也可学习过程中再按需生成）</span>
                  </label>
                )}

                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs text-stone-500 hover:text-stone-800 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  复习风格与老师划重点（可选）
                  {showAdvanced ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>

                {showAdvanced && (
                  <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {(Object.keys(STUDY_MODE_META) as StudyMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onUpdatePack((prev) => ({ ...prev, studyMode: mode }))}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                            pack.studyMode === mode
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-stone-700 border-stone-200 hover:border-stone-300'
                          }`}
                        >
                          {STUDY_MODE_META[mode].label}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      value={pack.customInstructions}
                      onChange={(e) =>
                        onUpdatePack((prev) => ({ ...prev, customInstructions: e.target.value }))
                      }
                      placeholder="例如：老师说第 5 章必考大题；多整理 SQL 和范式分解..."
                      className="w-full px-3 py-2 text-xs bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-indigo-500 resize-none"
                    />
                  </div>
                )}
              </div>

              {hasVisionOnlyFiles && !visionSupported && (
                <div className="flex items-start justify-between gap-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      部分图片或扫描版 PDF 未提取到离线文字，而当前模型（<strong>{llmConfig.model}</strong>）未开启视觉识图，建议切换支持识图的模型。
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenApiSettings}
                    className="underline font-semibold shrink-0 cursor-pointer"
                  >
                    切换模型
                  </button>
                </div>
              )}

              {genError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{genError}</span>
                </div>
              )}

              {isGenerating && (
                <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2">
                  <div className="flex items-center justify-between gap-3 text-xs font-medium text-indigo-900">
                    <span className="flex items-center gap-2 min-w-0">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600 shrink-0" />
                      <span className="truncate">{genStageText || '正在生成...'}</span>
                    </span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono">{genPercent}%</span>
                      {onStopGenerate && (
                        <button
                          type="button"
                          onClick={onStopGenerate}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <Square className="w-2.5 h-2.5 fill-current" />
                          停止
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-indigo-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full transition-all duration-500"
                      style={{ width: `${genPercent}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={isGenerating}
                onClick={() =>
                  onGenerate(
                    selectedGoal === 'recitation'
                      ? 'recitation'
                      : includePracticeWithClassroom
                      ? 'full'
                      : 'classroom'
                  )
                }
                className={`w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-white text-sm font-semibold shadow-xs transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  selectedGoal === 'recitation'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    正在为你整理...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    {selectedGoal === 'recitation' ? '生成考前背诵手册' : '开始互动精讲复习'}
                  </>
                )}
              </button>
            </section>
          )}
        </>
      )}

      {/* Preview File Modal */}
      {previewFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-stone-200 bg-stone-50">
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-stone-900 truncate">{previewFile.name}</h4>
                <p className="text-xs text-stone-500">
                  {previewFile.pageImages
                    ? `扫描版 PDF（已渲染 ${previewFile.pageImages.length} 页）`
                    : previewFile.kind === 'image'
                    ? '图片课件预览'
                    : `提取纯文本共 ${previewFile.charCount.toLocaleString()} 字`}
                </p>
              </div>
              <button
                onClick={() => setPreviewFile(null)}
                aria-label="关闭预览"
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              {previewFile.pageImages && previewFile.pageImages.length > 0 ? (
                <div className="space-y-4">
                  {previewFile.pageImages.map((imgUrl, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="text-[11px] font-mono text-stone-400">第 {idx + 1} 页</div>
                      <img
                        src={imgUrl}
                        alt={`${previewFile.name} 第 ${idx + 1} 页`}
                        className="max-w-full rounded-xl border border-stone-200 mx-auto"
                      />
                    </div>
                  ))}
                </div>
              ) : previewFile.imageDataUrl ? (
                <img
                  src={previewFile.imageDataUrl}
                  alt={previewFile.name}
                  className="max-w-full rounded-xl border border-stone-200 mx-auto"
                />
              ) : (
                <pre className="whitespace-pre-wrap text-xs leading-relaxed text-stone-700 font-mono bg-stone-50 p-4 rounded-xl border border-stone-200">
                  {previewFile.extractedText}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Paste Text Modal */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-stone-200 bg-stone-50">
              <h4 className="text-sm font-semibold text-stone-900">粘贴讲义 / 课堂笔记</h4>
              <button
                onClick={() => setShowPasteModal(false)}
                aria-label="关闭"
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <input
                type="text"
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                placeholder="笔记标题（如：第4章重点笔记）"
                className="w-full px-3.5 py-2 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:border-indigo-500 focus:bg-white"
              />
              <textarea
                rows={8}
                value={pasteContent}
                onChange={(e) => setPasteContent(e.target.value)}
                placeholder="将书本段落、课件文字直接粘贴在这里..."
                className="w-full px-3.5 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:border-indigo-500 focus:bg-white resize-y"
              />
            </div>
            <div className="flex justify-end gap-2 px-5 py-3.5 border-t border-stone-200 bg-stone-50">
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="px-4 py-2 text-xs text-stone-600 hover:text-stone-900 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleAddPastedNote}
                disabled={!pasteContent.trim()}
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-xl cursor-pointer"
              >
                添加到资料库
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
