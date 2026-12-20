import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileText,
  Flame,
  FolderUp,
  Loader2,
  Sparkles,
  Square,
  Target,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import type { FolderFileEntry, LLMConfig, MountedFolder, StudyPack, UploadedFile } from '../types';
import { formatFileSize, parseUploadedFile } from '../services/fileParser';
import { buildMountedFolderFromFiles, readFolderEntryAsFile } from '../services/folderService';
import { generateExamPrediction, isAbortError, isElectronRuntime } from '../services/llmService';
import { FolderBrowserPanel } from './FolderBrowserPanel';
import { ExamHeatmapView } from './ExamHeatmapView';
import { RichContent } from './RichContent';

interface Props {
  pack: StudyPack;
  llmConfig: LLMConfig;
  mountedFolders: MountedFolder[];
  onAddMountedFolders: (folders: MountedFolder[]) => void;
  onRemoveMountedFolder: (folderId: string) => void;
  onRefreshDiskFolder?: (folderId: string) => void;
  onOpenSourceSplit: (fileId: string, pageNumber: number, keywords: string[], title?: string) => void;
  onUpdatePack: (updater: (prev: StudyPack) => StudyPack) => void;
  onOpenApiSettings: () => void;
}

export const ExamPredictionView: React.FC<Props> = ({
  pack,
  llmConfig,
  mountedFolders,
  onAddMountedFolders,
  onRemoveMountedFolder,
  onRefreshDiskFolder,
  onOpenSourceSplit,
  onUpdatePack,
  onOpenApiSettings,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [parsing, setParsing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openAnswers, setOpenAnswers] = useState<Record<string, boolean>>({});
  const [previewExam, setPreviewExam] = useState<UploadedFile | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!previewExam) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewExam(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewExam]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const pastExams = pack.files.filter((f) => f.sourceRole === 'past_exam');
  const validPastExams = pastExams.filter((f) => f.enabled && f.status === 'ready');
  const coursewareFiles = pack.files.filter(
    (f) => f.sourceRole !== 'past_exam' && f.enabled && f.status === 'ready'
  );
  const report = pack.materials?.examPrediction || null;

  const handleUploadPastExams = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setParsing(true);
    setError(null);
    const added: UploadedFile[] = [];
    for (const file of Array.from(fileList)) {
      const parsed = await parseUploadedFile(file);
      parsed.sourceRole = 'past_exam';
      added.push(parsed);
    }
    onUpdatePack((prev) => ({
      ...prev,
      files: [...prev.files, ...added],
      updatedAt: Date.now(),
    }));
    setParsing(false);
  };

  const handleFolderSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const mounted = buildMountedFolderFromFiles(Array.from(fileList), '往年真题文件夹');
    if (mounted) {
      onAddMountedFolders([mounted]);
    }
  };

  const handlePickPastExamFolderSmart = async () => {
    if (isElectronRuntime() && window.studyForgeElectron?.pickDiskFolder) {
      const res = await window.studyForgeElectron.pickDiskFolder();
      if (!res.canceled && res.folder) {
        onAddMountedFolders([res.folder]);
      }
      return;
    }
    folderInputRef.current?.click();
  };

  const handleImportPastExamsFromFolder = async (entries: FolderFileEntry[]) => {
    if (entries.length === 0) return;
    setParsing(true);
    setError(null);
    const added: UploadedFile[] = [];
    for (const entry of entries) {
      try {
        const rawFile = await readFolderEntryAsFile(entry);
        const parsed = await parseUploadedFile(rawFile);
        parsed.relativePath = entry.relativePath;
        parsed.diskPath = entry.diskPath;
        parsed.mtimeMs = entry.mtimeMs;
        parsed.diskStatus = entry.diskPath ? 'synced' : undefined;
        parsed.sourceRole = 'past_exam';
        added.push(parsed);
      } catch {
        // skip unreadable
      }
    }
    onUpdatePack((prev) => {
      const existingPastKeys = new Set(
        prev.files.filter((f) => f.sourceRole === 'past_exam').map((f) => f.relativePath || f.name)
      );
      const deduped = added.filter((f) => !existingPastKeys.has(f.relativePath || f.name));
      return {
        ...prev,
        files: [...prev.files, ...deduped],
        updatedAt: Date.now(),
      };
    });
    setParsing(false);
  };

  const handleStopPrediction = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setAnalyzing(false);
  };

  const handleRunPrediction = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAnalyzing(true);
    setError(null);
    try {
      const result = await generateExamPrediction({
        config: llmConfig,
        coursewareFiles,
        pastExamFiles: pastExams.filter((f) => f.enabled && f.status === 'ready'),
        customInstructions: pack.customInstructions,
        signal: controller.signal,
      });

      onUpdatePack((prev) => ({
        ...prev,
        materials: prev.materials
          ? { ...prev.materials, examPrediction: result }
          : {
              courseOverview: result.summary,
              teacherOpening: '已完成往年真题与课件的交叉押题分析。',
              coreThemes: result.hotspots.slice(0, 4).map((h) => h.topic),
              studyAdvice: '建议优先攻克高频复现考点榜单中的前 3 项，并亲手做一遍模拟押题。',
              totalEstimatedHours: 3,
              outline: [],
              lessonSegments: [],
              revealedSegmentCount: 1,
              knowledgePoints: [],
              recitationItems: [],
              hasRecitationPack: false,
              examPrediction: result,
              flashcards: [],
              quiz: [],
              cheatSheet: { terms: [], comparisons: [] },
              hasPracticePack: false,
              generatedAt: Date.now(),
              modelUsed: llmConfig.model,
            },
        updatedAt: Date.now(),
      }));
    } catch (err: any) {
      if (!isAbortError(err)) {
        setError(err?.message || '押题分析失败，请检查 API 配置。');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setAnalyzing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Instant Zero-Token Local Heatmap */}
      <ExamHeatmapView
        coursewareFiles={coursewareFiles}
        pastExamFiles={validPastExams}
        onOpenSourceSplit={onOpenSourceSplit}
      />

      {/* Upload Past Exams Card */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-semibold">
              <Flame className="w-3 h-3" />
              往年卷 × 本学期课件 交叉押题
            </div>
            <h3 className="text-base font-bold text-stone-900">上传往年期中 / 期末试卷及答案</h3>
            <p className="text-xs text-stone-500">
              AI 将把往年真题与当前空间的 {coursewareFiles.length} 份本学期课件交叉比对，找出连年复现的高频考点、出题换汤不换药的套路，并生成今年模拟押题。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.pptx,.md,.txt,.png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(e) => {
                void handleUploadPastExams(e.target.files);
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
            <button
              type="button"
              disabled={parsing}
              onClick={() => void handlePickPastExamFolderSmart()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold transition cursor-pointer"
            >
              <FolderUp className="w-3.5 h-3.5" />
              上传真题文件夹（按需勾选）
            </button>
            <button
              type="button"
              disabled={parsing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition cursor-pointer"
            >
              {parsing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
              选择真题文件
            </button>
          </div>
        </div>

        {/* Mounted Folder Picker directly inside Past Exam view */}
        {mountedFolders.length > 0 && (
          <FolderBrowserPanel
            folders={mountedFolders}
            importedFiles={pastExams}
            isImporting={parsing}
            defaultRole="past_exam"
            onImportSelected={(entries) => handleImportPastExamsFromFolder(entries)}
            onAddFolderClick={() => void handlePickPastExamFolderSmart()}
            onRemoveFolder={onRemoveMountedFolder}
            onRefreshDiskFolder={onRefreshDiskFolder}
          />
        )}

        {/* Past Exam Files List */}
        {pastExams.length > 0 ? (
          <div className="space-y-2">
            {pastExams.map((f) => (
              <div
                key={f.id}
                className={`flex items-start sm:items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs ${
                  f.status === 'error'
                    ? 'bg-rose-50/70 border-rose-300'
                    : f.warningMessage
                    ? 'bg-amber-50/40 border-amber-200'
                    : 'bg-rose-50/30 border-rose-200/70'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={f.enabled}
                    disabled={f.status !== 'ready'}
                    onChange={(e) =>
                      onUpdatePack((prev) => ({
                        ...prev,
                        files: prev.files.map((x) =>
                          x.id === f.id ? { ...x, enabled: e.target.checked } : x
                        ),
                      }))
                    }
                    className="mt-0.5 rounded accent-rose-600 cursor-pointer shrink-0"
                  />
                  <FileText
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      f.status === 'error' ? 'text-rose-600' : 'text-rose-500'
                    }`}
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-stone-900 truncate">{f.name}</span>
                      <span className="text-stone-400 shrink-0">
                        {formatFileSize(f.size)}
                        {f.pageCount ? ` · ${f.pageCount} 页` : ''}
                        {f.status === 'ready' && f.kind !== 'image' ? ` · ${f.charCount.toLocaleString()} 字` : ''}
                      </span>
                      {f.status === 'ready' ? (
                        <span className="inline-flex items-center gap-0.5 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3 h-3" /> 可用
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-rose-700 font-semibold">
                          <AlertCircle className="w-3 h-3" /> 已拦截
                        </span>
                      )}
                    </div>
                    {f.status === 'error' && f.errorMessage && (
                      <div className="text-[11px] text-rose-700 leading-relaxed">
                        {f.errorMessage}
                      </div>
                    )}
                    {f.warningMessage && (
                      <div className="text-[11px] text-amber-800 inline-flex items-start gap-1 leading-relaxed">
                        <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0 mt-0.5" />
                        <span>{f.warningMessage}</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {f.status === 'ready' && (
                    <button
                      type="button"
                      onClick={() => setPreviewExam(f)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-stone-600 hover:text-indigo-700 hover:bg-white transition cursor-pointer"
                      title="预览真题解析内容"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      预览
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePack((prev) => ({
                        ...prev,
                        files: prev.files.filter((x) => x.id !== f.id),
                      }))
                    }
                    className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                    title="移除试卷"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-stone-50 border border-dashed border-stone-300 text-xs text-stone-500 text-center">
            暂未上传往年试卷（支持 PDF / DOCX / MD / TXT / 拍照图片，不支持旧版 .doc）。上传后点击下方按钮即可开始交叉押题分析。
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              {error}
            </span>
            <button
              type="button"
              onClick={onOpenApiSettings}
              className="underline font-semibold shrink-0 cursor-pointer"
            >
              检查 API
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-stone-500">
            将使用 <strong className="text-stone-800">{validPastExams.length}</strong> 份有效真题与{' '}
            <strong className="text-stone-800">{coursewareFiles.length}</strong> 份有效课件进行比对
          </span>
          <div className="flex items-center gap-2">
            {analyzing && (
              <button
                type="button"
                onClick={handleStopPrediction}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                停止
              </button>
            )}
            <button
              type="button"
              disabled={analyzing || validPastExams.length === 0}
              onClick={handleRunPrediction}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  正在交叉比对真题与课件...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  {report ? '重新交叉比对押题' : '开始真题对比 & 生成今年押题'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Prediction Report */}
      {report && (
        <div className="space-y-5">
          {/* Summary Banner */}
          <div className="bg-gradient-to-br from-rose-50 via-white to-amber-50/50 border border-rose-200/80 rounded-2xl p-5 sm:p-6 space-y-3">
            <div className="text-xs font-bold text-rose-800 uppercase tracking-wider flex items-center gap-1.5">
              <Target className="w-4 h-4 text-rose-600" />
              交叉押题总研判
            </div>
            <p className="text-sm text-stone-800 leading-relaxed">{report.summary}</p>
            {report.paperStructure && (
              <div className="text-xs text-stone-600 bg-white/80 border border-stone-200/70 rounded-xl px-4 py-2.5">
                <strong className="text-stone-800">常见卷面与题型规律：</strong>
                {report.paperStructure}
              </div>
            )}
          </div>

          {/* Hotspots */}
          <div className="space-y-4">
            {report.hotspots.map((hot, idx) => {
              const showAns = !!openAnswers[hot.id];
              return (
                <article
                  key={hot.id}
                  className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-bold">
                          TOP {idx + 1} · {hot.frequencyLabel}
                        </span>
                        <span className="text-xs text-stone-500">{hot.chapter}</span>
                      </div>
                      <h4 className="text-base font-bold text-stone-900">{hot.topic}</h4>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {hot.questionTypes.map((qt, i) => (
                        <span
                          key={i}
                          className="px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[11px] font-medium"
                        >
                          {qt}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed">
                    <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/70 text-amber-950">
                      <div className="font-bold text-amber-900 mb-1">命题套路（往年怎么考）</div>
                      {hot.examPattern}
                    </div>
                    <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200/70 text-indigo-950">
                      <div className="font-bold text-indigo-900 mb-1 flex items-center gap-1">
                        <BookOpen className="w-3.5 h-3.5" />
                        本学期课件对应位置
                      </div>
                      {hot.coursewareMatch}
                    </div>
                  </div>

                  {/* Predicted Question */}
                  <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
                    <div className="text-xs font-bold text-rose-700">今年高命中率模拟押题：</div>
                    <div className="text-sm font-medium text-stone-900 leading-relaxed">
                      <RichContent content={hot.predictedQuestion} />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenAnswers((prev) => ({ ...prev, [hot.id]: !prev[hot.id] }))
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                    >
                      {showAns ? (
                        <>
                          收起参考解题思路 <ChevronUp className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          展开参考解题思路与踩分点 <ChevronDown className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                    {showAns && (
                      <div className="pt-2 border-t border-stone-200 text-xs text-stone-700 leading-relaxed">
                        <RichContent content={hot.referenceOutline} />
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
      {/* Past Exam Preview Modal */}
      {previewExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-stone-200 bg-stone-50">
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-stone-900 truncate">{previewExam.name}</h4>
                <p className="text-xs text-stone-500">
                  {previewExam.kind === 'image'
                    ? '往年真题图片预览'
                    : `提取纯文本共 ${previewExam.charCount.toLocaleString()} 字`}
                </p>
              </div>
              <button
                onClick={() => setPreviewExam(null)}
                aria-label="关闭预览"
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1 space-y-3">
              {previewExam.warningMessage && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{previewExam.warningMessage}</span>
                </div>
              )}
              {previewExam.pageImages && previewExam.pageImages.length > 0 ? (
                <div className="space-y-4">
                  {previewExam.pageImages.map((imgUrl, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <div className="text-[11px] font-mono text-stone-400">第 {idx + 1} 页</div>
                      <img
                        src={imgUrl}
                        alt={`${previewExam.name} 第 ${idx + 1} 页`}
                        className="max-w-full rounded-xl border border-stone-200 mx-auto shadow-2xs"
                      />
                    </div>
                  ))}
                </div>
              ) : previewExam.imageDataUrl ? (
                <img
                  src={previewExam.imageDataUrl}
                  alt={previewExam.name}
                  className="max-w-full rounded-xl border border-stone-200 mx-auto"
                />
              ) : (
                <pre className="whitespace-pre-wrap text-xs leading-relaxed text-stone-700 font-mono bg-stone-50 p-4 rounded-xl border border-stone-200">
                  {previewExam.extractedText}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
