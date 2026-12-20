import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Flame,
  GitBranch,
  Lightbulb,
  ListTree,
  Target,
} from 'lucide-react';
import type { StudyMaterials } from '../types';

interface Props {
  materials: StudyMaterials;
  onJumpToChapterKnowledge: (chapterTitle: string) => void;
}

const PRIORITY_STYLE = {
  critical: {
    label: '核心必考',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500',
  },
  important: {
    label: '重点掌握',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
  },
  familiar: {
    label: '了解熟悉',
    badge: 'bg-stone-100 text-stone-600 border-stone-200',
    dot: 'bg-stone-400',
  },
};

export const OutlineView: React.FC<Props> = ({ materials, onJumpToChapterKnowledge }) => {
  const [viewMode, setViewMode] = useState<'list' | 'tree'>('list');
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Course Executive Summary */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg">
              <Compass className="w-3.5 h-3.5" />
              课程全局脉络
            </div>
            <p className="text-sm text-stone-700 leading-relaxed pt-1">{materials.courseOverview}</p>
          </div>
          <div className="flex items-center gap-3 bg-stone-50 border border-stone-200/80 rounded-xl px-4 py-3 shrink-0">
            <Clock className="w-5 h-5 text-indigo-600" />
            <div>
              <div className="text-[11px] text-stone-500">建议总复习时长</div>
              <div className="text-base font-bold text-stone-900">{materials.totalEstimatedHours} 小时</div>
            </div>
          </div>
        </div>

        {/* Core Themes */}
        {materials.coreThemes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-medium text-stone-500 mr-1">核心主线：</span>
            {materials.coreThemes.map((theme, idx) => (
              <span
                key={idx}
                className="px-3 py-1 rounded-full bg-stone-100 text-stone-800 text-xs font-medium border border-stone-200/70"
              >
                {theme}
              </span>
            ))}
          </div>
        )}

        {/* Study Advice */}
        <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-950 leading-relaxed">
          <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">备考策略建议：</span>
            {materials.studyAdvice}
          </div>
        </div>
      </div>

      {/* View Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-bold text-stone-900">章节总复习提纲</h3>
          <span className="text-xs text-stone-500">共 {materials.outline.length} 个核心模块</span>
        </div>
        <div className="inline-flex p-1 rounded-xl bg-stone-200/70 text-xs font-medium">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              viewMode === 'list' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <ListTree className="w-3.5 h-3.5" />
            层级提纲视图
          </button>
          <button
            type="button"
            onClick={() => setViewMode('tree')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              viewMode === 'tree' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            知识脑图视图
          </button>
        </div>
      </div>

      {/* List View */}
      {viewMode === 'list' ? (
        <div className="space-y-4">
          {materials.outline.map((node, index) => {
            const pStyle = PRIORITY_STYLE[node.priority];
            const isCollapsed = !!collapsedIds[node.id];
            return (
              <div
                key={node.id}
                className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-2xs print-break-inside-avoid"
              >
                <div
                  onClick={() => toggleCollapse(node.id)}
                  className="px-5 py-4 flex items-start justify-between gap-4 cursor-pointer hover:bg-stone-50/70 transition"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 text-stone-400">
                      {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-semibold text-indigo-600">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <h4 className="text-sm sm:text-base font-bold text-stone-900">{node.title}</h4>
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${pStyle.badge}`}>
                          {node.priority === 'critical' && <Flame className="w-3 h-3 inline mr-0.5 -mt-0.5" />}
                          {pStyle.label}
                        </span>
                      </div>
                      <p className="text-xs text-stone-600 leading-relaxed">{node.summary}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs text-stone-500 font-mono bg-stone-100 px-2.5 py-1 rounded-lg">
                      ~{node.estimatedMinutes} min
                    </span>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="px-5 pb-5 pt-1 border-t border-stone-100 space-y-3 bg-stone-50/30">
                    <div className="grid grid-cols-1 gap-2.5 pt-2">
                      {node.subtopics.map((sub, sIdx) => (
                        <div
                          key={sIdx}
                          className="p-3.5 rounded-xl bg-white border border-stone-200/80 space-y-1.5"
                        >
                          <div className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${pStyle.dot}`} />
                            <span className="text-sm font-semibold text-stone-900">{sub.title}</span>
                          </div>
                          <p className="text-xs text-stone-700 leading-relaxed pl-4">{sub.keyPoint}</p>
                          {sub.examTip && (
                            <div className="ml-4 mt-1.5 inline-flex items-start gap-1.5 text-[11px] text-indigo-800 bg-indigo-50/80 px-2.5 py-1.5 rounded-lg">
                              <Target className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                              <span>
                                <strong>考点提示：</strong>
                                {sub.examTip}
                              </span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => onJumpToChapterKnowledge(node.title)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        查看本章知识点精讲 →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Visual Mindmap / Tree View */
        <div className="bg-white border border-stone-200 rounded-2xl p-6 overflow-x-auto">
          <div className="min-w-[720px] flex items-center gap-8 py-4">
            {/* Root Node */}
            <div className="shrink-0 w-44 p-4 rounded-2xl bg-indigo-600 text-white shadow-md text-center">
              <div className="text-[11px] text-indigo-200 font-medium">知识体系总纲</div>
              <div className="text-sm font-bold mt-1">{materials.outline.length} 大核心模块</div>
              <div className="text-[11px] text-indigo-100 mt-1">
                约 {materials.totalEstimatedHours} 小时
              </div>
            </div>

            {/* Branches */}
            <div className="flex-1 space-y-5 border-l-2 border-indigo-200 pl-6">
              {materials.outline.map((node) => {
                const pStyle = PRIORITY_STYLE[node.priority];
                return (
                  <div key={node.id} className="relative flex items-start gap-5">
                    <div className="absolute -left-6 top-5 w-6 h-0.5 bg-indigo-200" />
                    <div className="w-56 shrink-0 p-3.5 rounded-xl border border-stone-200 bg-stone-50 shadow-2xs">
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${pStyle.badge}`}>
                          {pStyle.label}
                        </span>
                        <span className="text-[10px] font-mono text-stone-400">{node.estimatedMinutes}m</span>
                      </div>
                      <div className="text-xs font-bold text-stone-900 leading-snug">{node.title}</div>
                    </div>

                    <div className="flex-1 space-y-2 border-l border-stone-200 pl-4">
                      {node.subtopics.map((sub, i) => (
                        <div
                          key={i}
                          className="relative px-3 py-2 rounded-lg bg-white border border-stone-200/80 text-xs"
                        >
                          <div className="absolute -left-4 top-1/2 w-4 h-px bg-stone-200" />
                          <div className="font-semibold text-stone-800">{sub.title}</div>
                          <div className="text-[11px] text-stone-500 mt-0.5 line-clamp-2">{sub.keyPoint}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
