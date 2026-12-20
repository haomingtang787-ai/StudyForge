import React, { useMemo } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  MessageSquarePlus,
  ShieldAlert,
} from 'lucide-react';
import type { StudyPack } from '../types';
import { RichContent } from './RichContent';

interface Props {
  pack: StudyPack;
  onOpenSourceForQuery: (queryText: string, title: string) => void;
  onResolveWeakItem: (
    kind: 'quiz' | 'feynman' | 'recitation' | 'knowledge' | 'flashcard',
    id: string
  ) => void;
  onAskTutor: (prompt: string) => void;
}

export interface WeakEntry {
  kind: 'quiz' | 'feynman' | 'recitation' | 'knowledge' | 'flashcard';
  id: string;
  badge: string;
  badgeCls: string;
  chapter: string;
  title: string;
  detail: string;
}

export function collectWeakEntries(pack: StudyPack): WeakEntry[] {
  const m = pack.materials;
  if (!m) return [];
  const list: WeakEntry[] = [];

  // 1. Wrong quiz questions (MCQ + user-flagged short_answer)
  const wrongSet = new Set(pack.wrongQuizIds || []);
  for (const q of m.quiz) {
    if (wrongSet.has(q.id)) {
      list.push({
        kind: 'quiz',
        id: q.id,
        badge: '刷题做错',
        badgeCls: 'bg-rose-50 text-rose-700 border-rose-200',
        chapter: q.chapter,
        title: q.question,
        detail: `**参考答案**：${q.correctAnswer}\n\n**解析**：${q.explanation}`,
      });
    }
  }

  // 2. Low-score Feynman items (supports both recitationItems and knowledgePoints fallback)
  const feynmanSet = new Set(pack.feynmanWeakIds || []);
  const matchedFeynman = new Set<string>();

  for (const r of m.recitationItems || []) {
    if (feynmanSet.has(r.id)) {
      matchedFeynman.add(r.id);
      list.push({
        kind: 'feynman',
        id: r.id,
        badge: '费曼抽查未达标',
        badgeCls: 'bg-purple-50 text-purple-700 border-purple-200',
        chapter: r.chapter,
        title: r.title,
        detail: r.reciteContent.replace(/\{\{([^}]+)\}\}/g, '**$1**'),
      });
    }
  }

  for (const kp of m.knowledgePoints || []) {
    if (feynmanSet.has(kp.id) && !matchedFeynman.has(kp.id)) {
      matchedFeynman.add(kp.id);
      list.push({
        kind: 'feynman',
        id: kp.id,
        badge: '费曼抽查未达标',
        badgeCls: 'bg-purple-50 text-purple-700 border-purple-200',
        chapter: kp.chapter,
        title: kp.title,
        detail: `${kp.summary}\n\n${kp.details}`,
      });
    }
  }

  // 3. Fuzzy recitation items (deduped against Feynman items)
  for (const r of m.recitationItems || []) {
    if (r.status === 'fuzzy' && !matchedFeynman.has(r.id)) {
      list.push({
        kind: 'recitation',
        id: r.id,
        badge: '背诵模糊',
        badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
        chapter: r.chapter,
        title: r.title,
        detail: `${r.reciteContent.replace(/\{\{([^}]+)\}\}/g, '**$1**')}${
          r.mnemonic ? `\n\n> **口诀**：${r.mnemonic}` : ''
        }`,
      });
    }
  }

  // 4. Fuzzy knowledge points (deduped against Feynman items)
  for (const kp of m.knowledgePoints || []) {
    if (kp.mastery === 'fuzzy' && !matchedFeynman.has(kp.id)) {
      list.push({
        kind: 'knowledge',
        id: kp.id,
        badge: '知识点模糊',
        badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
        chapter: kp.chapter,
        title: kp.title,
        detail: `${kp.summary}\n\n${kp.details}`,
      });
    }
  }

  // 5. Review flashcards
  for (const fc of m.flashcards || []) {
    if (fc.status === 'review') {
      list.push({
        kind: 'flashcard',
        id: fc.id,
        badge: '闪卡待复习',
        badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        chapter: fc.chapter,
        title: fc.front,
        detail: fc.back,
      });
    }
  }

  return list;
}

export const WeakPointRescueView: React.FC<Props> = ({
  pack,
  onOpenSourceForQuery,
  onResolveWeakItem,
  onAskTutor,
}) => {
  const entries = useMemo(() => collectWeakEntries(pack), [pack]);

  const hasCourseware = pack.files.some(
    (f) => f.sourceRole !== 'past_exam' && f.status === 'ready' && f.enabled
  );

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Header Banner */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full">
            <ShieldAlert className="w-3.5 h-3.5" />
            全站薄弱点自动闭环汇总
          </div>
          <h3 className="text-base font-bold text-stone-900">
            考前最后 30 分钟抢救错题本（当前共 {entries.length} 项）
          </h3>
          <p className="text-xs text-stone-500">
            自动汇总你在「自测刷题做错」「费曼抽查 &lt; 75 分」「背诵/知识点标为模糊」「闪卡还不熟」的全部条目，无需手动抄错题。
          </p>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center space-y-3 shadow-2xs">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
          <div className="text-base font-bold text-stone-900">太稳了！目前没有任何待抢救的错题或模糊点</div>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            当你在「挖空背诵手册」「知识点整理」标出“模糊”，或在「自测刷题」答错、「费曼抽查」得分低于 75 分时，对应条目会自动汇聚到这里。
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {entries.map((item) => (
            <article
              key={`${item.kind}_${item.id}`}
              className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3.5 shadow-2xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${item.badgeCls}`}
                    >
                      <AlertTriangle className="w-3 h-3" />
                      {item.badge}
                    </span>
                    <span className="text-xs text-stone-500">{item.chapter}</span>
                  </div>
                  <h4 className="text-sm sm:text-base font-bold text-stone-900">{item.title}</h4>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {hasCourseware && (
                    <button
                      type="button"
                      onClick={() => onOpenSourceForQuery(`${item.title} ${item.detail}`, item.title)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      对照原课件
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onResolveWeakItem(item.kind, item.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    已攻克
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200/80 text-sm text-stone-800">
                <RichContent content={item.detail} />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onAskTutor(
                      `我在「${item.title}」这里卡壳了（${item.badge}），请用最直观的例子帮我彻底讲通，并告诉我考场怎么避免再错！`
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  让私教针对这个薄弱点急救讲解 →
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
