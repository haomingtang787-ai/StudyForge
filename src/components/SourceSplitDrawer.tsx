import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flame,
  Loader2,
  Sparkles,
  Square,
  X,
  Zap,
} from 'lucide-react';
import type { LLMConfig, UploadedFile } from '../types';
import { splitFileIntoPages, type SlidePage } from '../services/heatmapService';
import { isAbortError, isElectronRuntime, streamSlideDeepDive } from '../services/llmService';
import { RichContent } from './RichContent';

interface Props {
  open: boolean;
  coursewareFiles: UploadedFile[];
  pastExamFiles: UploadedFile[];
  initialFileId?: string | null;
  initialPageNumber?: number;
  highlightKeywords?: string[];
  contextTitle?: string;
  llmConfig: LLMConfig;
  onClose: () => void;
  onOpenApiSettings: () => void;
}

function buildDrawerPages(file: UploadedFile): SlidePage[] {
  if (file.isScannedPdf && file.pageImages && file.pageImages.length > 0) {
    const pageOcrMap = new Map<number, string>();
    const ocrRegex = /===\s*第\s*(\d+)\s*页\s*\[本机 OCR\]\s*===/g;
    const matches = Array.from((file.extractedText || '').matchAll(ocrRegex));
    for (let i = 0; i < matches.length; i++) {
      const pageNum = parseInt(matches[i][1], 10);
      const start = (matches[i].index ?? 0) + matches[i][0].length;
      const end = i + 1 < matches.length ? matches[i + 1].index ?? file.extractedText.length : file.extractedText.length;
      const body = file.extractedText.slice(start, end).trim();
      if (body) pageOcrMap.set(pageNum, body);
    }

    return file.pageImages.map((_, idx) => {
      const pageNumber = idx + 1;
      const pageOcr = pageOcrMap.get(pageNumber);
      return {
        pageNumber,
        label: `第 ${pageNumber} 页`,
        text: pageOcr || `[扫描版 PDF 第 ${pageNumber} 页：${file.name}]`,
      };
    });
  }
  return splitFileIntoPages(file);
}

function renderHighlightedText(text: string, keywords: string[]) {
  if (!keywords || keywords.length === 0) return text;
  const escaped = keywords
    .filter((k) => k.trim().length >= 2)
    .slice(0, 8)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (escaped.length === 0) return text;

  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    const isHit = escaped.some((kw) => new RegExp(`^${kw}$`, 'i').test(part));
    if (isHit) {
      return (
        <mark
          key={idx}
          className="bg-amber-200/80 text-stone-950 px-0.5 rounded font-semibold"
        >
          {part}
        </mark>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const SourceSplitDrawer: React.FC<Props> = ({
  open,
  coursewareFiles,
  pastExamFiles,
  initialFileId,
  initialPageNumber = 1,
  highlightKeywords = [],
  contextTitle,
  llmConfig,
  onClose,
  onOpenApiSettings,
}) => {
  const validCourseware = useMemo(
    () => coursewareFiles.filter((f) => f.status === 'ready'),
    [coursewareFiles]
  );
  const validPastExams = useMemo(
    () => pastExamFiles.filter((f) => f.status === 'ready'),
    [pastExamFiles]
  );
  const validFiles = useMemo(
    () => [...validCourseware, ...validPastExams],
    [validCourseware, validPastExams]
  );

  const [selectedFileId, setSelectedFileId] = useState<string>(initialFileId || validFiles[0]?.id || '');
  const [pageIdx, setPageIdx] = useState(0);
  const [aiOutput, setAiOutput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const currentFile = validFiles.find((f) => f.id === selectedFileId) || validFiles[0];
  const pages = useMemo(() => (currentFile ? buildDrawerPages(currentFile) : []), [currentFile]);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      return;
    }
    if (validFiles.length === 0) {
      onClose();
      return;
    }
    const targetId =
      initialFileId && validFiles.some((f) => f.id === initialFileId)
        ? initialFileId
        : validFiles[0]?.id || '';
    setSelectedFileId(targetId);
    const file = validFiles.find((f) => f.id === targetId);
    const filePages = file ? buildDrawerPages(file) : [];
    const foundIdx = filePages.findIndex((p) => p.pageNumber === initialPageNumber);
    setPageIdx(foundIdx >= 0 ? foundIdx : 0);
    setAiOutput('');
    setError(null);
  }, [open, initialFileId, initialPageNumber, validFiles, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => () => abortRef.current?.abort(), []);

  if (!open || !currentFile) return null;

  const safePageIdx = Math.min(pageIdx, Math.max(0, pages.length - 1));
  const currentPage = pages[safePageIdx];
  const scannedImage =
    currentFile.pageImages && currentFile.pageImages[safePageIdx]
      ? currentFile.pageImages[safePageIdx]
      : currentFile.imageDataUrl;

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleStreamDive = async (mode: 'explain' | 'exam_angle' | 'sprint') => {
    if (streaming) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreaming(true);
    setError(null);
    setAiOutput('');

    const examSnippet = validPastExams
      .filter((f) => f.extractedText)
      .map((f) => `《${f.name}》: ${f.extractedText.slice(0, 700)}`)
      .join('\n\n');

    try {
      await streamSlideDeepDive({
        config: llmConfig,
        fileName: currentFile.name,
        pageLabel: currentPage?.label || `第 ${safePageIdx + 1} 页`,
        pageText: currentPage?.text || currentFile.extractedText,
        pageImageUrl: scannedImage,
        matchedKeywords: highlightKeywords,
        mode,
        pastExamSnippet: examSnippet,
        onChunk: (full) => setAiOutput(full),
        signal: controller.signal,
      });
    } catch (err: any) {
      if (!isAbortError(err)) {
        setError(err?.message || '流式精讲失败，请检查 API 配置。');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setStreaming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/55 backdrop-blur-xs p-3 sm:p-5">
      <div className="bg-white border border-stone-200 rounded-2xl shadow-2xl w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="px-5 py-3.5 border-b border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-stone-900 truncate">
                左原文 · 右流式深讲 {contextTitle ? `（${contextTitle}）` : ''}
              </div>
              <div className="text-[11px] text-stone-500">
                实时对照原课件或往年真题页码，按页流式深讲不崩 JSON，支持 LaTeX 公式、代码与 Mermaid 图解
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭双栏对照"
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-200/70 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Split Body */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
          {/* LEFT PANE: Original Slide / PDF / Exam Page */}
          <div className="flex flex-col min-h-0 bg-stone-50/40">
            <div className="px-4 py-2.5 border-b border-stone-200 bg-white flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <select
                  value={currentFile.id}
                  onChange={(e) => {
                    abortRef.current?.abort();
                    setStreaming(false);
                    setSelectedFileId(e.target.value);
                    setPageIdx(0);
                    setAiOutput('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-stone-50 border border-stone-200 text-xs font-medium text-stone-800 max-w-[230px] truncate"
                >
                  {validCourseware.length > 0 && (
                    <optgroup label="本学期课件">
                      {validCourseware.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {validPastExams.length > 0 && (
                    <optgroup label="往年真题 / 试卷">
                      {validPastExams.map((f) => (
                        <option key={f.id} value={f.id}>
                          [真题] {f.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {currentFile.sourceRole === 'past_exam' && (
                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold shrink-0">
                    往年真题
                  </span>
                )}
                {currentFile.diskPath && isElectronRuntime() && (
                  <button
                    type="button"
                    onClick={() => void window.studyForgeElectron?.openDiskFileNative?.(currentFile.diskPath!)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-medium cursor-pointer shrink-0"
                    title="调用本机 WPS / 默认程序打开原件"
                  >
                    <ExternalLink className="w-3 h-3" />
                    打开原件
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  disabled={safePageIdx <= 0}
                  onClick={() => {
                    abortRef.current?.abort();
                    setStreaming(false);
                    setPageIdx((i) => Math.max(0, i - 1));
                  }}
                  className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-stone-600 px-1.5">
                  {currentPage?.label || `第 ${safePageIdx + 1} 页`} / {Math.max(1, pages.length)}
                </span>
                <button
                  type="button"
                  disabled={safePageIdx >= pages.length - 1}
                  onClick={() => {
                    abortRef.current?.abort();
                    setStreaming(false);
                    setPageIdx((i) => Math.min(pages.length - 1, i + 1));
                  }}
                  className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {highlightKeywords.length > 0 && currentFile.sourceRole !== 'past_exam' && (
              <div className="px-4 py-2 bg-amber-50/70 border-b border-amber-200/70 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-amber-900 font-semibold">命中高亮词：</span>
                {highlightKeywords.slice(0, 6).map((kw, i) => (
                  <span
                    key={i}
                    className="px-1.5 py-0.5 rounded bg-amber-200/80 text-stone-900 font-medium"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5">
              {scannedImage ? (
                <div className="space-y-2">
                  {currentFile.isScannedPdf && currentFile.pageCount && currentFile.pageCount > pages.length && (
                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 text-center">
                      扫描版 PDF 共 {currentFile.pageCount} 页，当前已自动渲染前 {pages.length} 页预览
                    </div>
                  )}
                  <img
                    src={scannedImage}
                    alt={`${currentFile.name} ${currentPage?.label || ''}`}
                    className="max-w-full rounded-xl border border-stone-200 mx-auto shadow-xs"
                  />
                </div>
              ) : (
                <div className="bg-white border border-stone-200 rounded-xl p-5 text-sm leading-7 text-stone-800 whitespace-pre-wrap font-sans shadow-2xs">
                  {renderHighlightedText(
                    currentPage?.text || currentFile.extractedText,
                    highlightKeywords
                  )}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PANE: Streaming AI Deep Dive */}
          <div className="flex flex-col min-h-0 bg-white">
            <div className="px-4 py-2.5 border-b border-stone-200 bg-stone-50/60 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={streaming}
                onClick={() => handleStreamDive('explain')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
              >
                {streaming ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                流式精讲当前页（含公式/图解）
              </button>
              <button
                type="button"
                disabled={streaming}
                onClick={() => handleStreamDive('exam_angle')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              >
                <Flame className="w-3.5 h-3.5" />
                这页期末怎么考？
              </button>
              <button
                type="button"
                disabled={streaming}
                onClick={() => handleStreamDive('sprint')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              >
                <Zap className="w-3.5 h-3.5" />
                速通口诀版
              </button>
              {streaming && (
                <button
                  type="button"
                  onClick={handleStop}
                  className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  停止
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {error && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2 mb-4">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={onOpenApiSettings}
                    className="underline font-semibold shrink-0 cursor-pointer"
                  >
                    去配置 API
                  </button>
                </div>
              )}

              {aiOutput ? (
                <RichContent content={aiOutput} className="text-sm text-stone-800" />
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-3 text-stone-400">
                  <Sparkles className="w-8 h-8 text-indigo-400" />
                  <div className="text-sm font-semibold text-stone-700">
                    对照左侧原文，按需流式深讲这一页
                  </div>
                  <p className="text-xs leading-relaxed max-w-sm">
                    不再把一整门课挤进一次 JSON 里浅尝辄止。点击上方任意按钮，AI 将针对左侧这一页实时流式输出带 LaTeX 公式、SQL/代码和 Mermaid 结构图的深度讲解。
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
