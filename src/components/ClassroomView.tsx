import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Compass,
  Lightbulb,
  Loader2,
  MessageSquareMore,
  Quote,
  Send,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react';
import type { LLMConfig, LessonSegment, StudyMaterials } from '../types';
import { evaluateSegmentCheck, isAbortError, streamSegmentAction } from '../services/llmService';
import { RichContent } from './RichContent';

interface Props {
  materials: StudyMaterials;
  llmConfig: LLMConfig;
  hasCourseware?: boolean;
  onRevealNext: () => void;
  onRevealAll: () => void;
  onUpdateSegment: (segmentId: string, patch: Partial<LessonSegment>) => void;
  onOpenSourceForQuery?: (queryText: string, title: string) => void;
  onAskTutorWithContext: (prompt: string) => void;
  onGoToMaterials: () => void;
  onOpenApiSettings: () => void;
}

export const ClassroomView: React.FC<Props> = ({
  materials,
  llmConfig,
  hasCourseware = false,
  onRevealNext,
  onRevealAll,
  onUpdateSegment,
  onOpenSourceForQuery,
  onAskTutorWithContext,
  onGoToMaterials,
  onOpenApiSettings,
}) => {
  const segments = materials.lessonSegments || [];
  const revealedCount = Math.min(
    Math.max(1, materials.revealedSegmentCount || 1),
    Math.max(1, segments.length)
  );
  const visibleSegments = segments.slice(0, revealedCount);
  const hasMore = revealedCount < segments.length;

  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [busySegId, setBusySegId] = useState<string | null>(null);
  const [segError, setSegError] = useState<Record<string, string>>({});
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const handleStopAction = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusySegId(null);
  };

  const handleContinue = () => {
    onRevealNext();
    setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 80);
  };

  const handleSubmitCheck = async (seg: LessonSegment) => {
    const answer = (draftAnswers[seg.id] || '').trim();
    if (!answer || busySegId) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setSegError((prev) => ({ ...prev, [seg.id]: '' }));
    setBusySegId(seg.id);
    onUpdateSegment(seg.id, { userAnswer: answer });

    try {
      const feedback = await evaluateSegmentCheck({
        config: llmConfig,
        segment: seg,
        userAnswer: answer,
        signal: controller.signal,
      });
      onUpdateSegment(seg.id, { userAnswer: answer, teacherFeedback: feedback });
      setDraftAnswers((prev) => ({ ...prev, [seg.id]: '' }));
    } catch (err: any) {
      if (!isAbortError(err)) {
        setSegError((prev) => ({
          ...prev,
          [seg.id]: err?.message || '老师点评失败，请检查 API 配置。',
        }));
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusySegId(null);
    }
  };

  const handleInlineAction = async (
    seg: LessonSegment,
    action: 'detail' | 'expand' | 'sprint'
  ) => {
    if (busySegId) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setSegError((prev) => ({ ...prev, [seg.id]: '' }));
    setBusySegId(seg.id);

    const label =
      action === 'detail'
        ? '**【换个例子细讲】**'
        : action === 'expand'
        ? '**【跳出课件拓展】**'
        : '**【一分钟速通版】**';

    const priorReply = (seg.deepDiveReply || '').trim();
    const prefix = priorReply ? `${priorReply}\n\n---\n\n` : '';
    onUpdateSegment(seg.id, { deepDiveReply: `${prefix}${label}\n正在整理讲解...` });
    let hasStreamed = false;

    try {
      await streamSegmentAction({
        config: llmConfig,
        segment: seg,
        action,
        signal: controller.signal,
        onChunk: (fullText) => {
          hasStreamed = true;
          onUpdateSegment(seg.id, { deepDiveReply: `${prefix}${label}\n${fullText}` });
        },
      });
    } catch (err: any) {
      if (isAbortError(err)) {
        if (!hasStreamed) onUpdateSegment(seg.id, { deepDiveReply: priorReply });
      } else {
        onUpdateSegment(seg.id, { deepDiveReply: priorReply });
        setSegError((prev) => ({
          ...prev,
          [seg.id]: err?.message || '生成补充讲解失败，请检查 API 配置。',
        }));
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusySegId(null);
    }
  };

  if (segments.length === 0) {
    return (
      <div className="max-w-3xl mx-auto my-12 bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-3">
        <BookOpenCheck className="w-8 h-8 text-indigo-500 mx-auto" />
        <h3 className="text-base font-bold text-stone-900">当前复习空间暂未生成分段精讲</h3>
        <p className="text-xs text-stone-500">
          回到「课件上传」重新生成，或载入最新示例课件体验逐段互动精讲课堂。
        </p>
      </div>
    );
  }

  const progressPercent = Math.round((revealedCount / segments.length) * 100);

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Top Pacing Progress Bar */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
              <Sparkles className="w-3 h-3" />
              分段互动精讲
            </span>
            <span className="text-xs text-stone-500">
              当前进度：第 <strong className="text-stone-900">{revealedCount}</strong> / {segments.length} 段
            </span>
          </div>
          <p className="text-xs text-stone-500">
            一次只讲透一个小难点，不一口气倒完。每段都能随时喊停细讲、跳出课件拓展或做一句小互动。
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="flex-1 sm:w-36 h-2 bg-stone-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          {hasMore && (
            <button
              type="button"
              onClick={onRevealAll}
              className="text-xs text-stone-500 hover:text-indigo-700 transition cursor-pointer shrink-0"
            >
              展开全部
            </button>
          )}
        </div>
      </div>

      {/* Teacher Opening Greeting */}
      <div className="bg-gradient-to-r from-indigo-50/90 to-stone-50 border border-indigo-200/70 rounded-2xl p-5 flex items-start gap-3.5">
        <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 text-sm font-bold shadow-xs">
          师
        </div>
        <div className="space-y-1">
          <div className="text-xs font-bold text-indigo-900">私教开场</div>
          <p className="text-sm text-stone-700 leading-relaxed">{materials.teacherOpening}</p>
        </div>
      </div>

      {/* Revealed Lesson Segments */}
      <div className="space-y-5">
        {visibleSegments.map((seg, idx) => {
          const isBusy = busySegId === seg.id;
          const anyBusy = Boolean(busySegId);
          const errorMsg = segError[seg.id];

          return (
            <article
              key={seg.id}
              className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-2xs"
            >
              {/* Segment Header */}
              <div className="px-5 py-3.5 border-b border-stone-100 bg-stone-50/60 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-mono text-[11px] font-semibold">
                    第 {idx + 1} 段
                  </span>
                  <span className="text-xs font-medium text-stone-500">{seg.chapter}</span>
                </div>
                <span className="text-[11px] text-stone-400 font-mono">
                  {idx + 1} / {segments.length}
                </span>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                <h3 className="text-base sm:text-lg font-bold text-stone-900 leading-snug">
                  {seg.title}
                </h3>

                {/* Source Quote Anchor */}
                {seg.sourceQuote && (
                  <blockquote className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-stone-50 border-l-3 border-indigo-400 text-xs text-stone-600 leading-relaxed">
                    <Quote className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-stone-500 mr-1.5">课件原句：</span>
                      {seg.sourceQuote}
                    </div>
                  </blockquote>
                )}

                {/* Natural Teacher Explanation (with KaTeX + Markdown + Mermaid) */}
                <RichContent
                  content={seg.explain}
                  className="text-sm sm:text-[15px] text-stone-800"
                />

                {/* Beyond-the-slide note */}
                {seg.beyondSlideNote && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80 text-xs text-emerald-950 leading-relaxed">
                    <Compass className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-emerald-800 mr-1">课件外拓展：</span>
                      {seg.beyondSlideNote}
                    </div>
                  </div>
                )}

                {/* Inline Interactive Action Pills */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => handleInlineAction(seg, 'detail')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-indigo-50 hover:text-indigo-700 text-stone-700 text-xs font-medium transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                    没太懂，换个例子细讲
                  </button>
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => handleInlineAction(seg, 'expand')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-emerald-50 hover:text-emerald-700 text-stone-700 text-xs font-medium transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Compass className="w-3.5 h-3.5 text-emerald-600" />
                    跳出课件拓展背景
                  </button>
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => handleInlineAction(seg, 'sprint')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-amber-50 hover:text-amber-800 text-stone-700 text-xs font-medium transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Zap className="w-3.5 h-3.5 text-indigo-500" />
                    太慢了，给我速通版
                  </button>
                  {hasCourseware && onOpenSourceForQuery && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenSourceForQuery(`${seg.title} ${seg.sourceQuote}`, seg.title)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      对照原课件
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onAskTutorWithContext(
                        `关于刚才讲的「${seg.title}」，我想再追问一下：`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 hover:border-indigo-300 hover:text-indigo-700 text-stone-600 text-xs font-medium transition cursor-pointer"
                  >
                    <MessageSquareMore className="w-3.5 h-3.5" />
                    去私教对话自由追问
                  </button>
                </div>

                {/* Inline Deep Dive Reply */}
                {seg.deepDiveReply && (
                  <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200/80 text-sm text-stone-800 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-indigo-700 font-semibold">
                      <span>私教补充讲解</span>
                      {isBusy ? (
                        <button
                          type="button"
                          onClick={handleStopAction}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-900 hover:bg-stone-800 text-white font-semibold cursor-pointer"
                        >
                          <Square className="w-2.5 h-2.5 fill-current" />
                          停止生成
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUpdateSegment(seg.id, { deepDiveReply: '' })}
                          className="text-stone-400 hover:text-rose-600 font-normal cursor-pointer"
                        >
                          清空补充
                        </button>
                      )}
                    </div>
                    <RichContent content={seg.deepDiveReply} />
                  </div>
                )}

                {/* Error hint */}
                {errorMsg && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
                    <span>{errorMsg}</span>
                    <button
                      type="button"
                      onClick={onOpenApiSettings}
                      className="underline font-semibold shrink-0 cursor-pointer"
                    >
                      去配置 API
                    </button>
                  </div>
                )}

                {/* Pause & Check Mini-Interaction */}
                {seg.checkQuestion && (
                  <div className="mt-3 p-4 rounded-xl bg-amber-50/60 border border-amber-200/80 space-y-3">
                    <div className="flex items-start gap-2 text-xs sm:text-sm font-semibold text-amber-950">
                      <span className="px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold shrink-0 mt-0.5">
                        停一下
                      </span>
                      <span>{seg.checkQuestion}</span>
                    </div>

                    {seg.teacherFeedback ? (
                      <div className="space-y-2 text-xs">
                        <div className="px-3 py-2 rounded-lg bg-white/80 border border-amber-200/60 text-stone-700">
                          <span className="font-semibold text-stone-900">你的想法：</span>
                          {seg.userAnswer}
                        </div>
                        <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 leading-relaxed flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold">老师点评：</span>
                            {seg.teacherFeedback}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={draftAnswers[seg.id] || ''}
                          onChange={(e) =>
                            setDraftAnswers((prev) => ({ ...prev, [seg.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSubmitCheck(seg);
                            }
                          }}
                          placeholder="用自己的话答一句，答错也没关系（不答也可以直接继续下一段）"
                          className="flex-1 px-3.5 py-2 text-xs bg-white border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/30 focus:border-amber-400"
                        />
                        <button
                          type="button"
                          disabled={anyBusy || !(draftAnswers[seg.id] || '').trim()}
                          onClick={() => handleSubmitCheck(seg)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-45 text-white text-xs font-semibold transition cursor-pointer shrink-0"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          提交给老师点评
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Bottom Next-Segment Pacing Action */}
      <div ref={bottomRef} className="pt-1 pb-6">
        {hasMore ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
            <div className="text-xs text-stone-600">
              下一段预告：
              <strong className="text-stone-900 ml-1">
                {segments[revealedCount]?.title}
              </strong>
              <span className="text-stone-400 ml-2">（不额外消耗 Token）</span>
            </div>
            <button
              type="button"
              onClick={handleContinue}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition cursor-pointer"
            >
              听懂了，继续讲下一段
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-6 text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <div className="text-base font-bold text-emerald-950">
              太棒了！本套课件的 {segments.length} 段核心精讲已全部学完
            </div>
            <p className="text-xs text-emerald-800">
              接下来可以去「复习资料库」刷记忆闪卡与自测题巩固，或随时在「AI 私教对话」里针对薄弱点深挖。
            </p>
            <div className="flex justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onGoToMaterials}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
              >
                去刷闪卡与自测习题 →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
