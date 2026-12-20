import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Circle,
  Code2,
  HelpCircle,
  MessageSquarePlus,
  Search,
  Tag,
} from 'lucide-react';
import type { KnowledgePoint, MasteryStatus } from '../types';
import { RichContent } from './RichContent';

interface Props {
  points: KnowledgePoint[];
  initialChapterFilter?: string;
  hasCourseware?: boolean;
  onUpdateMastery: (pointId: string, mastery: MasteryStatus) => void;
  onOpenSourceForQuery?: (queryText: string, title: string) => void;
  onAskTutor: (question: string) => void;
}

const IMPORTANCE_BADGE = {
  high: { label: '核心高频', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  medium: { label: '重要概念', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  low: { label: '拓展了解', cls: 'bg-stone-100 text-stone-600 border-stone-200' },
};

export const KnowledgePointsView: React.FC<Props> = ({
  points,
  initialChapterFilter = 'ALL',
  hasCourseware = false,
  onUpdateMastery,
  onOpenSourceForQuery,
  onAskTutor,
}) => {
  const [search, setSearch] = useState('');
  const [chapterFilter, setChapterFilter] = useState(initialChapterFilter);
  const [importanceFilter, setImportanceFilter] = useState<'ALL' | 'high' | 'medium' | 'low'>('ALL');
  const [masteryFilter, setMasteryFilter] = useState<'ALL' | MasteryStatus>('ALL');

  useEffect(() => {
    setChapterFilter(initialChapterFilter);
  }, [initialChapterFilter]);

  const chapters = useMemo(() => {
    const set = new Set(points.map((p) => p.chapter));
    return Array.from(set);
  }, [points]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return points.filter((p) => {
      if (chapterFilter !== 'ALL' && p.chapter !== chapterFilter) return false;
      if (importanceFilter !== 'ALL' && p.importance !== importanceFilter) return false;
      if (masteryFilter !== 'ALL' && p.mastery !== masteryFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.summary} ${p.details} ${p.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [points, search, chapterFilter, importanceFilter, masteryFilter]);

  const stats = useMemo(() => {
    const total = points.length || 1;
    const mastered = points.filter((p) => p.mastery === 'mastered').length;
    const fuzzy = points.filter((p) => p.mastery === 'fuzzy').length;
    return {
      total: points.length,
      mastered,
      fuzzy,
      unstarted: points.length - mastered - fuzzy,
      percent: Math.round((mastered / total) * 100),
    };
  }, [points]);

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Mastery Progress Banner */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-stone-900">知识点掌握进度</h3>
          <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600">
            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" /> 已掌握 {stats.mastered}
            </span>
            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
              <HelpCircle className="w-3.5 h-3.5" /> 模糊需强化 {stats.fuzzy}
            </span>
            <span className="inline-flex items-center gap-1 text-stone-500">
              <Circle className="w-3.5 h-3.5" /> 未开始 {stats.unstarted}
            </span>
          </div>
        </div>
        <div className="w-full sm:w-64 space-y-1.5">
          <div className="flex justify-between text-xs font-medium">
            <span className="text-stone-500">总体掌握度</span>
            <span className="font-mono text-indigo-700">{stats.percent}%</span>
          </div>
          <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-300"
              style={{ width: `${stats.percent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索知识点、关键词、标签..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
          />
        </div>

        <select
          value={chapterFilter}
          onChange={(e) => setChapterFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-xl text-stone-700 focus:outline-none focus:border-indigo-500"
        >
          <option value="ALL">全部章节</option>
          {chapters.map((ch) => (
            <option key={ch} value={ch}>
              {ch}
            </option>
          ))}
        </select>

        <select
          value={importanceFilter}
          onChange={(e) => setImportanceFilter(e.target.value as any)}
          className="px-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-xl text-stone-700 focus:outline-none focus:border-indigo-500"
        >
          <option value="ALL">全部重要度</option>
          <option value="high">核心高频</option>
          <option value="medium">重要概念</option>
          <option value="low">拓展了解</option>
        </select>

        <select
          value={masteryFilter}
          onChange={(e) => setMasteryFilter(e.target.value as any)}
          className="px-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-xl text-stone-700 focus:outline-none focus:border-indigo-500"
        >
          <option value="ALL">全部掌握状态</option>
          <option value="unstarted">未开始</option>
          <option value="fuzzy">模糊需强化</option>
          <option value="mastered">已掌握</option>
        </select>
      </div>

      {/* Knowledge Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center text-sm text-stone-500">
          没有符合当前筛选条件的知识点，试试清空搜索或切换筛选条件。
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((kp) => {
            const imp = IMPORTANCE_BADGE[kp.importance];
            return (
              <article
                key={kp.id}
                className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs print-break-inside-avoid"
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${imp.cls}`}>
                        {imp.label}
                      </span>
                      <span className="text-xs text-stone-500">{kp.chapter}</span>
                    </div>
                    <h4 className="text-base font-bold text-stone-900">{kp.title}</h4>
                  </div>

                  {/* Mastery Selector */}
                  <div className="inline-flex items-center p-1 rounded-xl bg-stone-100 text-[11px] font-medium shrink-0">
                    {(
                      [
                        { val: 'unstarted', label: '未开始', activeCls: 'bg-white text-stone-800 shadow-2xs' },
                        { val: 'fuzzy', label: '模糊', activeCls: 'bg-amber-500 text-white shadow-2xs' },
                        { val: 'mastered', label: '已掌握', activeCls: 'bg-emerald-600 text-white shadow-2xs' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => onUpdateMastery(kp.id, opt.val)}
                        className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                          kp.mastery === opt.val ? opt.activeCls : 'text-stone-500 hover:text-stone-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* One-line summary */}
                <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-100 text-sm font-medium text-indigo-950">
                  {kp.summary}
                </div>

                {/* Detailed explanation */}
                <RichContent content={kp.details} className="text-sm text-stone-700" />

                {/* Formula or Example */}
                {kp.formulaOrExample && (
                  <div className="rounded-xl bg-stone-900 text-stone-100 p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-300 uppercase tracking-wider">
                      <Code2 className="w-3.5 h-3.5" />
                      公式 / 核心示例
                    </div>
                    <pre className="text-xs font-mono whitespace-pre-wrap leading-relaxed text-stone-100">
                      {kp.formulaOrExample}
                    </pre>
                  </div>
                )}

                {/* Common Pitfalls */}
                {kp.commonPitfalls && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50/70 border border-rose-200/80 text-xs text-rose-900 leading-relaxed">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">易错避坑：</span>
                      {kp.commonPitfalls}
                    </div>
                  </div>
                )}

                {/* Footer Tags + Ask Tutor */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {kp.tags.map((tag, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 text-stone-600 text-[11px]"
                      >
                        <Tag className="w-3 h-3 text-stone-400" />
                        {tag}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    {hasCourseware && onOpenSourceForQuery && (
                      <button
                        type="button"
                        onClick={() => onOpenSourceForQuery(`${kp.title} ${kp.summary}`, kp.title)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-indigo-700 hover:bg-stone-100 px-2.5 py-1.5 rounded-lg transition cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        对照原课件
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onAskTutor(`请帮我用通俗易懂的例子进一步讲解「${kp.title}」，并出 1 道典型考题巩固。`)
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg transition cursor-pointer"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      向 AI 助教追问此知识点
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
