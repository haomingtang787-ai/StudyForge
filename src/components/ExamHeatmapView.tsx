import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Flame,
  Radar,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { UploadedFile } from '../types';
import { computeExamCoursewareHeatmap, type HeatmapFileResult } from '../services/heatmapService';

interface Props {
  coursewareFiles: UploadedFile[];
  pastExamFiles: UploadedFile[];
  onOpenSourceSplit: (fileId: string, pageNumber: number, keywords: string[], title?: string) => void;
}

const TIER_BADGE: Record<HeatmapFileResult['tier'], { label: string; cls: string; bar: string }> = {
  hot: {
    label: '🔥 高频必考',
    cls: 'bg-rose-50 text-rose-700 border-rose-200',
    bar: 'bg-rose-500',
  },
  warm: {
    label: '⚡ 中频常考',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
    bar: 'bg-amber-500',
  },
  cold: {
    label: '💤 历年少考',
    cls: 'bg-stone-100 text-stone-600 border-stone-200',
    bar: 'bg-stone-300',
  },
};

export const ExamHeatmapView: React.FC<Props> = ({
  coursewareFiles,
  pastExamFiles,
  onOpenSourceSplit,
}) => {
  const [tierFilter, setTierFilter] = useState<'ALL' | 'hot' | 'warm' | 'cold'>('ALL');

  const results = useMemo(
    () => computeExamCoursewareHeatmap(coursewareFiles, pastExamFiles),
    [coursewareFiles, pastExamFiles]
  );

  const validCourseCount = coursewareFiles.filter((f) => f.status === 'ready' && f.extractedText).length;
  const validExamCount = pastExamFiles.filter((f) => f.status === 'ready' && f.extractedText).length;

  const counts = useMemo(
    () => ({
      hot: results.filter((r) => r.tier === 'hot').length,
      warm: results.filter((r) => r.tier === 'warm').length,
      cold: results.filter((r) => r.tier === 'cold').length,
    }),
    [results]
  );

  const filtered = useMemo(
    () => (tierFilter === 'ALL' ? results : results.filter((r) => r.tier === tierFilter)),
    [results, tierFilter]
  );

  if (validCourseCount === 0 || validExamCount === 0) {
    return (
      <div className="bg-gradient-to-br from-amber-50/70 via-white to-rose-50/50 border border-amber-200/80 rounded-2xl p-6 space-y-2.5">
        <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
          <Radar className="w-4.5 h-4.5 text-rose-600" />
          真题 × 课件考点热力图（本地毫秒级算完，0 Token 消耗）
        </div>
        <p className="text-xs text-stone-600 leading-relaxed">
          同时导入「本学期课件」与「往年真题」后，系统会立刻在本地自动交叉比对每一份 PPT 与每一张往年卷，标出哪几份课件是<strong>高频必考</strong>、哪几份历年几乎没考过可以跳过，并支持点击直接打开「左原文 · 右流式精讲」！
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-2xs">
      {/* Header */}
      <div className="px-5 py-4 border-b border-stone-200 bg-gradient-to-r from-rose-50/60 via-white to-amber-50/40 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Radar className="w-4.5 h-4.5 text-rose-600" />
            <h3 className="text-sm font-bold text-stone-900">
              真题反推课件 · 考点热力图（本地实时计算 · 0 Token）
            </h3>
          </div>
          <p className="text-xs text-stone-500">
            已用 {validExamCount} 份有效真题交叉扫描 {validCourseCount} 份课件：优先看红色高频课件，灰色少考课件考前可直接略过！
          </p>
        </div>

        <div className="inline-flex p-0.5 rounded-xl bg-stone-100 text-xs font-medium">
          {(
            [
              { id: 'ALL', label: `全部 (${results.length})` },
              { id: 'hot', label: `🔥 高频 (${counts.hot})` },
              { id: 'warm', label: `⚡ 中频 (${counts.warm})` },
              { id: 'cold', label: `💤 少考 (${counts.cold})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTierFilter(t.id)}
              className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                tierFilter === t.id
                  ? 'bg-white text-stone-900 shadow-2xs font-semibold'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ranked Courseware Heatmap Rows */}
      <div className="divide-y divide-stone-100">
        {filtered.map((item) => {
          const badge = TIER_BADGE[item.tier];
          return (
            <div key={item.fileId} className="p-4 sm:p-5 space-y-3 hover:bg-stone-50/50 transition">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border shrink-0 ${badge.cls}`}>
                    {badge.label}
                  </span>
                  <span className="text-sm font-bold text-stone-900 truncate">{item.fileName}</span>
                  <span className="text-xs text-stone-400">
                    ({item.pageCount} 页 · 命中 {item.matchedExamNames.length} 份真题)
                  </span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="flex items-center gap-2 w-28">
                    <div className="flex-1 h-2 bg-stone-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${badge.bar}`}
                        style={{ width: `${item.heatScore}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono font-bold text-stone-700 w-8 text-right">
                      {item.heatScore}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenSourceSplit(
                        item.fileId,
                        item.topPages[0]?.pageNumber || 1,
                        item.topKeywords,
                        item.fileName
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    左原文 · 右精讲
                  </button>
                </div>
              </div>

              {/* Matched Exam Keywords */}
              {item.topKeywords.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-stone-400 flex items-center gap-1">
                    <Flame className="w-3 h-3 text-rose-400" /> 高频重合词：
                  </span>
                  {item.topKeywords.map((kw, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200/70 font-medium"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              )}

              {/* Direct Jump to Hottest Slides */}
              {item.topPages.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {item.topPages.map((pg) => (
                    <button
                      key={pg.pageNumber}
                      type="button"
                      onClick={() =>
                        onOpenSourceSplit(item.fileId, pg.pageNumber, pg.matchedKeywords, `${item.fileName} ${pg.label}`)
                      }
                      className="text-left p-2.5 rounded-xl bg-stone-50 hover:bg-indigo-50/70 border border-stone-200/80 hover:border-indigo-300 transition cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-indigo-700 flex items-center gap-1">
                          <Zap className="w-3 h-3" /> {pg.label}
                        </span>
                        <span className="text-stone-400 flex items-center gap-0.5">
                          <Sparkles className="w-2.5 h-2.5" /> 点击精讲
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-600 line-clamp-2 leading-relaxed">
                        {pg.snippet}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
