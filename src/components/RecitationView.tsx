import React, { useMemo, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  Compass,
  Download,
  Eye,
  EyeOff,
  Flame,
  Lightbulb,
  Loader2,
  MessageSquarePlus,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react';
import type { MasteryStatus, RecitationItem, RecitationTier, StudyMaterials } from '../types';
import { InlineRichText } from './RichContent';

interface Props {
  materials: StudyMaterials;
  isGeneratingRecitation?: boolean;
  recitationError?: string | null;
  onGenerateRecitation?: () => void;
  onUpdateStatus: (itemId: string, status: MasteryStatus) => void;
  onExportRecitationMd: (clozeBlanked: boolean) => void;
  onAskTutor: (prompt: string) => void;
}

const TIER_META: Record<
  RecitationTier,
  { label: string; badgeCls: string; borderCls: string; hint: string }
> = {
  must_memorize: {
    label: '必背压轴',
    badgeCls: 'bg-rose-50 text-rose-700 border-rose-200',
    borderCls: 'border-l-rose-500',
    hint: '简答 / 论述 / 计算高频必背',
  },
  understand_distinguish: {
    label: '理解辨析',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
    borderCls: 'border-l-amber-500',
    hint: '选择判断高频 · 抓区别与反例',
  },
  low_priority: {
    label: '低频略看',
    badgeCls: 'bg-stone-100 text-stone-600 border-stone-200',
    borderCls: 'border-l-stone-300',
    hint: '了解即可 · 考前无需死背',
  },
};

export const RecitationView: React.FC<Props> = ({
  materials,
  isGeneratingRecitation = false,
  recitationError = null,
  onGenerateRecitation,
  onUpdateStatus,
  onExportRecitationMd,
  onAskTutor,
}) => {
  const items = materials.recitationItems || [];
  const [clozeMode, setClozeMode] = useState(false);
  const [revealedBlanks, setRevealedBlanks] = useState<Record<string, boolean>>({});
  const [tierFilter, setTierFilter] = useState<'ALL' | RecitationTier>('ALL');
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);

  const counts = useMemo(() => {
    const must = items.filter((i) => i.tier === 'must_memorize').length;
    const dist = items.filter((i) => i.tier === 'understand_distinguish').length;
    const low = items.filter((i) => i.tier === 'low_priority').length;
    const mastered = items.filter((i) => i.status === 'mastered').length;
    return { must, dist, low, mastered, total: items.length };
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (tierFilter !== 'ALL' && item.tier !== tierFilter) return false;
      if (onlyUnmastered && item.status === 'mastered') return false;
      return true;
    });
  }, [items, tierFilter, onlyUnmastered]);

  if (!materials.hasRecitationPack && items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto my-12 bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-4 shadow-2xs">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <Brain className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-bold text-stone-900">
            智能考情研判 & 挖空背诵冲刺手册
          </h3>
          <p className="text-xs text-stone-500 leading-relaxed max-w-md mx-auto">
            不死板罗列 PPT！让大模型结合自身学科知识库与大学考试常识，帮你分清「必背压轴 / 理解辨析 / 低频略看」，提炼记忆口诀、踩分点与一键挖空背诵稿。
          </p>
        </div>
        {recitationError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
            {recitationError}
          </div>
        )}
        <button
          type="button"
          disabled={isGeneratingRecitation}
          onClick={onGenerateRecitation}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
        >
          {isGeneratingRecitation ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              正在结合学科常识研判重点并生成背诵手册...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              立即生成整门课背诵冲刺手册
            </>
          )}
        </button>
      </div>
    );
  }

  const toggleBlank = (blankKey: string) => {
    setRevealedBlanks((prev) => ({ ...prev, [blankKey]: !prev[blankKey] }));
  };

  const renderClozeText = (item: RecitationItem) => {
    const parts = item.reciteContent.split(/(\{\{[^}]+\}\})/g);
    return parts.map((part, idx) => {
      if (part.startsWith('{{') && part.endsWith('}}')) {
        const inner = part.slice(2, -2);
        const key = `${item.id}_${idx}`;
        if (!clozeMode) {
          return (
            <span
              key={key}
              className="mx-0.5 px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-800 font-semibold border border-indigo-200/70"
            >
              <InlineRichText text={inner} />
            </span>
          );
        }
        const isShown = !!revealedBlanks[key];
        return (
          <button
            key={key}
            type="button"
            onClick={() => toggleBlank(key)}
            className={`mx-0.5 px-2 py-0.5 rounded-md text-sm font-semibold border transition cursor-pointer inline-flex items-center ${
              isShown
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : 'bg-stone-800 text-stone-200 border-stone-800 hover:bg-indigo-700 hover:border-indigo-700'
            }`}
            title={isShown ? '点击重新遮挡' : '点击揭晓答案'}
          >
            {isShown ? <InlineRichText text={inner} /> : '点击揭晓'}
          </button>
        );
      }
      return <InlineRichText key={idx} text={part} />;
    });
  };

  const progressPct = counts.total > 0 ? Math.round((counts.mastered / counts.total) * 100) : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Exam Strategy & Weight Judgment Banner */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold">
              <Brain className="w-3.5 h-3.5" />
              AI 结合学科常识 · 整门课考情研判与减负策略
            </div>
            <p className="text-sm text-stone-700 leading-relaxed pt-1">
              {materials.examStrategySummary || materials.courseOverview}
            </p>
          </div>
          <div className="w-full sm:w-52 bg-stone-50 border border-stone-200/80 rounded-xl p-3.5 space-y-1.5 shrink-0">
            <div className="flex justify-between text-xs font-medium">
              <span className="text-stone-500">背诵进度</span>
              <span className="font-mono text-emerald-700">
                {counts.mastered}/{counts.total} ({progressPct}%)
              </span>
            </div>
            <div className="w-full h-2 bg-stone-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Tier distribution pills */}
        <div className="grid grid-cols-3 gap-2.5 pt-1">
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-50/70 border border-rose-200/70">
            <div className="text-[11px] font-semibold text-rose-700">必背压轴</div>
            <div className="text-lg font-bold text-rose-900 font-mono">{counts.must} 条</div>
          </div>
          <div className="px-3.5 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200/70">
            <div className="text-[11px] font-semibold text-amber-800">理解辨析</div>
            <div className="text-lg font-bold text-amber-950 font-mono">{counts.dist} 条</div>
          </div>
          <div className="px-3.5 py-2.5 rounded-xl bg-stone-100/80 border border-stone-200">
            <div className="text-[11px] font-semibold text-stone-600">低频略看（可省力）</div>
            <div className="text-lg font-bold text-stone-800 font-mono">{counts.low} 条</div>
          </div>
        </div>
      </div>

      {/* Sticky Cloze & Filter Toolbar */}
      <div className="no-print sticky top-28 z-10 bg-white/95 backdrop-blur-md border border-stone-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setClozeMode((v) => !v);
              setRevealedBlanks({});
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              clozeMode
                ? 'bg-stone-900 text-white shadow-xs'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
            }`}
          >
            {clozeMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {clozeMode ? '退出挖空，显示全部关键词' : '开启「挖空背诵模式」'}
          </button>

          {clozeMode && Object.keys(revealedBlanks).length > 0 && (
            <button
              type="button"
              onClick={() => setRevealedBlanks({})}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重新遮挡全部
            </button>
          )}

          <div className="inline-flex p-0.5 rounded-xl bg-stone-100 text-xs font-medium">
            {(
              [
                { id: 'ALL', label: `全部 (${counts.total})` },
                { id: 'must_memorize', label: `必背 (${counts.must})` },
                { id: 'understand_distinguish', label: `辨析 (${counts.dist})` },
                { id: 'low_priority', label: `略看 (${counts.low})` },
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

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <label className="inline-flex items-center gap-1.5 text-stone-600 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyUnmastered}
              onChange={(e) => setOnlyUnmastered(e.target.checked)}
              className="rounded accent-indigo-600"
            />
            只看还没背熟的
          </label>
          <button
            type="button"
            onClick={() => onExportRecitationMd(false)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700 font-medium cursor-pointer"
            title="导出带完整答案与口诀的 Markdown 背诵手册"
          >
            <Download className="w-3.5 h-3.5" />
            导出背诵稿
          </button>
          <button
            type="button"
            onClick={() => onExportRecitationMd(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700 font-medium cursor-pointer"
            title="导出关键词变成下划线空格的默写自测稿"
          >
            <Download className="w-3.5 h-3.5 text-indigo-600" />
            导出默写卷
          </button>
        </div>
      </div>

      {/* Recitation Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center space-y-2">
          <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
          <div className="text-sm font-bold text-stone-900">当前筛选下的背诵条目已全部搞定！</div>
          <button
            type="button"
            onClick={() => {
              setTierFilter('ALL');
              setOnlyUnmastered(false);
            }}
            className="text-xs text-indigo-600 hover:underline cursor-pointer"
          >
            查看全部背诵条目
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const meta = TIER_META[item.tier];
            return (
              <article
                key={item.id}
                className={`bg-white border border-stone-200 border-l-4 ${meta.borderCls} rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs print-break-inside-avoid`}
              >
                {/* Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${meta.badgeCls}`}
                      >
                        {item.tier === 'must_memorize' && <Flame className="w-3 h-3" />}
                        {meta.label}
                      </span>
                      <span className="text-xs text-stone-500">{item.chapter}</span>
                    </div>
                    <h4 className="text-base font-bold text-stone-900">{item.title}</h4>
                  </div>

                  {/* Mastery buttons */}
                  <div className="no-print inline-flex items-center p-1 rounded-xl bg-stone-100 text-[11px] font-medium shrink-0">
                    {(
                      [
                        { val: 'unstarted', label: '未背', cls: 'bg-white text-stone-800 shadow-2xs' },
                        { val: 'fuzzy', label: '模糊', cls: 'bg-amber-500 text-white shadow-2xs' },
                        { val: 'mastered', label: '已背熟', cls: 'bg-emerald-600 text-white shadow-2xs' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => onUpdateStatus(item.id, opt.val)}
                        className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                          item.status === opt.val ? opt.cls : 'text-stone-500 hover:text-stone-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Exam Judgment Reason */}
                <div className="flex items-start gap-2 text-xs text-stone-500 bg-stone-50 px-3.5 py-2 rounded-xl">
                  <Target className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-stone-700">考情研判：</strong>
                    {item.examReason}
                  </span>
                </div>

                {/* Main Recite Content with Cloze Support */}
                <div className="text-sm sm:text-[15px] text-stone-900 leading-8 whitespace-pre-line">
                  {renderClozeText(item)}
                </div>

                {/* Mnemonic Hook */}
                {item.mnemonic && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/80 text-xs text-amber-950 leading-relaxed">
                    <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">记忆口诀 / 速记钩子：</span>
                      <InlineRichText text={item.mnemonic} />
                    </div>
                  </div>
                )}

                {/* Scoring Points & Answer Template */}
                {(item.scoringPoints.length > 0 || item.answerTemplate) && (
                  <div className="p-4 rounded-xl bg-stone-50 border border-stone-200/80 space-y-2.5">
                    {item.scoringPoints.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-stone-600 uppercase tracking-wider">
                          考场踩分关键词
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {item.scoringPoints.map((pt, pIdx) => (
                            <span
                              key={pIdx}
                              className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-xs font-medium text-stone-800"
                            >
                              {pIdx + 1}. <InlineRichText text={pt} />
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {item.answerTemplate && (
                      <div className="text-xs text-stone-700 leading-relaxed pt-1 border-t border-stone-200/60">
                        <span className="font-semibold text-indigo-700">答题骨架：</span>
                        <InlineRichText text={item.answerTemplate} />
                      </div>
                    )}
                  </div>
                )}

                {/* AI Knowledge Base Supplement */}
                {item.knowledgeSupplement && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80 text-xs text-emerald-950 leading-relaxed">
                    <Compass className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-emerald-800">知识库补全（课件外补充）：</span>
                      <InlineRichText text={item.knowledgeSupplement} />
                    </div>
                  </div>
                )}

                {/* Footer Quick Ask */}
                <div className="no-print flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onAskTutor(`背诵条目「${item.title}」我还是有点容易记混，能帮我换个更形象的记忆法或出 1 道考题考考我吗？`)
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg transition cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    背不下来？让私教换个记法
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
