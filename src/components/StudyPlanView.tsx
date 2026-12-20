import React, { useMemo } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  Flame,
  Repeat,
  Sparkles,
} from 'lucide-react';
import type { StudyPack } from '../types';

interface Props {
  pack: StudyPack;
  onUpdateExamDate: (dateStr: string) => void;
  onToggleDailyTask: (taskKey: string) => void;
  onJumpToRecitation: () => void;
  onJumpToFeynman: () => void;
}

interface PlanTask {
  key: string;
  itemId: string;
  title: string;
  chapter: string;
  kind: 'new' | 'review';
  priority: 'high' | 'normal';
  alreadyMastered: boolean;
}

interface DayPlan {
  dayIndex: number;
  dateStr: string;
  label: string;
  isToday: boolean;
  tasks: PlanTask[];
}

function formatIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, offset: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + offset);
  return next;
}

export const StudyPlanView: React.FC<Props> = ({
  pack,
  onUpdateExamDate,
  onToggleDailyTask,
  onJumpToRecitation,
  onJumpToFeynman,
}) => {
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const examDateStr = pack.examDate || formatIsoDate(addDays(today, 5));

  const daysRemaining = useMemo(() => {
    const target = new Date(`${examDateStr}T00:00:00`);
    const diff = Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, Math.min(60, isNaN(diff) ? 5 : diff));
  }, [examDateStr, today]);

  const schedule: DayPlan[] = useMemo(() => {
    const m = pack.materials;
    if (!m) return [];

    // Include ALL items when computing slots so marking 1 item mastered doesn't re-shuffle everyone else's day
    const sourceItems: {
      id: string;
      title: string;
      chapter: string;
      priority: 'high' | 'normal';
      alreadyMastered: boolean;
    }[] = [];

    if (m.recitationItems && m.recitationItems.length > 0) {
      const sorted = [...m.recitationItems].sort((a, b) => {
        const order = { must_memorize: 0, understand_distinguish: 1, low_priority: 2 };
        return order[a.tier] - order[b.tier];
      });
      for (const r of sorted) {
        sourceItems.push({
          id: r.id,
          title: r.title,
          chapter: r.chapter,
          priority: r.tier === 'must_memorize' ? 'high' : 'normal',
          alreadyMastered: r.status === 'mastered',
        });
      }
    } else if (m.knowledgePoints.length > 0) {
      for (const kp of m.knowledgePoints) {
        sourceItems.push({
          id: kp.id,
          title: kp.title,
          chapter: kp.chapter,
          priority: kp.importance === 'high' ? 'high' : 'normal',
          alreadyMastered: kp.mastery === 'mastered',
        });
      }
    }

    const totalDays = Math.max(1, daysRemaining);
    const days: DayPlan[] = Array.from({ length: totalDays }, (_, i) => {
      const d = addDays(today, i);
      const dateStr = formatIsoDate(d);
      const label =
        daysRemaining === 0
          ? '今天考试 · 考前最后总览'
          : i === 0
          ? '今天 · 立即开始'
          : i === totalDays - 1 && totalDays > 1
          ? '考前最后一天（总复盘）'
          : `第 ${i + 1} 天`;
      return { dayIndex: i, dateStr, label, isToday: i === 0, tasks: [] };
    });

    if (sourceItems.length === 0) return days;

    const learnSpan = totalDays > 2 ? totalDays - 1 : totalDays;
    sourceItems.forEach((item, idx) => {
      const learnDay = Math.floor((idx / sourceItems.length) * learnSpan);
      days[learnDay].tasks.push({
        key: `${days[learnDay].dateStr}_new_${item.id}`,
        itemId: item.id,
        title: item.title,
        chapter: item.chapter,
        kind: 'new',
        priority: item.priority,
        alreadyMastered: item.alreadyMastered,
      });

      const reviewOffsets = [1, 3];
      for (const off of reviewOffsets) {
        const revDay = learnDay + off;
        if (revDay < totalDays) {
          days[revDay].tasks.push({
            key: `${days[revDay].dateStr}_rev${off}_${item.id}`,
            itemId: item.id,
            title: item.title,
            chapter: item.chapter,
            kind: 'review',
            priority: item.priority,
            alreadyMastered: item.alreadyMastered,
          });
        }
      }

      if (item.priority === 'high' && totalDays > 1 && learnDay !== totalDays - 1) {
        const lastDay = days[totalDays - 1];
        if (!lastDay.tasks.some((t) => t.itemId === item.id)) {
          lastDay.tasks.push({
            key: `${lastDay.dateStr}_eve_${item.id}`,
            itemId: item.id,
            title: item.title,
            chapter: item.chapter,
            kind: 'review',
            priority: 'high',
            alreadyMastered: item.alreadyMastered,
          });
        }
      }
    });

    return days;
  }, [pack.materials, daysRemaining, today]);

  const completedMap = pack.completedDailyTasks || {};
  const todayPlan = schedule[0];
  const todayTotal = todayPlan?.tasks.length || 0;
  const todayDone =
    todayPlan?.tasks.filter((t) => completedMap[t.key] || t.alreadyMastered).length || 0;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Countdown Hero */}
      <div className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 text-white rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-xs font-medium">
            <CalendarClock className="w-3.5 h-3.5 text-amber-300" />
            艾宾浩斯抗遗忘 · 每日待背排期
          </div>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl sm:text-4xl font-extrabold font-mono">{daysRemaining}</span>
            <span className="text-sm text-indigo-100">
              {daysRemaining === 0
                ? `就是今天考试！（目标日期：${examDateStr}）`
                : `天后考试（目标日期：${examDateStr}）`}
            </span>
          </div>
          <p className="text-xs text-indigo-100/85">
            系统已按「必背压轴优先 + 第1/3天滚动复习 + 考前总复盘」自动拆好每天任务，已背熟条目会自动同步打勾。
          </p>
        </div>

        <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-xl p-4 space-y-2.5 shrink-0">
          <label className="block text-[11px] font-medium text-indigo-100">设置 / 修改考试日期</label>
          <input
            type="date"
            value={examDateStr}
            min={formatIsoDate(today)}
            onChange={(e) => {
              if (e.target.value) onUpdateExamDate(e.target.value);
            }}
            className="w-full px-3 py-1.5 rounded-lg bg-white text-stone-900 text-xs font-mono font-semibold focus:outline-none"
          />
          <div className="flex gap-1.5">
            {[1, 3, 5, 7, 14].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onUpdateExamDate(formatIsoDate(addDays(today, d)))}
                className="px-2 py-1 rounded-md bg-white/15 hover:bg-white/25 text-[11px] font-medium transition cursor-pointer"
              >
                {d}天后
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Today's Focused Task Card */}
      {todayPlan && (
        <div className="bg-white border border-indigo-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-5 py-4 bg-indigo-50/60 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-indigo-950 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                今日待背清单（{todayPlan.dateStr}）
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                已完成 {todayDone} / {todayTotal} 项
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onJumpToRecitation}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                去挖空背诵 →
              </button>
              <button
                type="button"
                onClick={onJumpToFeynman}
                className="px-3 py-1.5 rounded-xl bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold cursor-pointer"
              >
                费曼抽查检验
              </button>
            </div>
          </div>

          <div className="divide-y divide-stone-100">
            {todayPlan.tasks.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-500">
                暂无可排期的背诵条目，请先生成背诵手册或知识点整理。
              </div>
            ) : (
              todayPlan.tasks.map((task) => {
                const done = !!completedMap[task.key] || task.alreadyMastered;
                return (
                  <div
                    key={task.key}
                    onClick={() => onToggleDailyTask(task.key)}
                    className={`px-5 py-3.5 flex items-center justify-between gap-3 cursor-pointer transition ${
                      done ? 'bg-stone-50/70 opacity-65' : 'hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {done ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                      ) : (
                        <Circle className="w-5 h-5 text-stone-300 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-medium truncate ${
                            done ? 'line-through text-stone-400' : 'text-stone-900'
                          }`}
                        >
                          {task.title}
                        </div>
                        <div className="text-[11px] text-stone-400">
                          {task.chapter}
                          {task.alreadyMastered && ' · 已标为掌握'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {task.priority === 'high' && (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[10px] font-semibold">
                          <Flame className="w-3 h-3" /> 必背
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                          task.kind === 'review'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-indigo-50 text-indigo-700'
                        }`}
                      >
                        {task.kind === 'review' && <Repeat className="w-2.5 h-2.5" />}
                        {task.kind === 'review' ? '抗遗忘复刷' : '首次攻克'}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Full Multi-Day Roadmap */}
      {schedule.length > 1 && (
        <div className="space-y-3">
          <h4 className="text-sm font-bold text-stone-900">后续每日滚动复习排期</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {schedule.slice(1).map((day) => (
              <div
                key={day.dateStr}
                className="bg-white border border-stone-200 rounded-2xl p-4 space-y-2.5 shadow-2xs"
              >
                <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                  <span className="text-xs font-bold text-stone-900">{day.label}</span>
                  <span className="text-[11px] font-mono text-stone-400">
                    {day.dateStr} · {day.tasks.length} 项
                  </span>
                </div>
                {day.tasks.length === 0 ? (
                  <div className="text-xs text-stone-400 py-2">自由机动 / 查漏补缺</div>
                ) : (
                  <ul className="space-y-1.5">
                    {day.tasks.map((t) => (
                      <li key={t.key} className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`truncate ${
                            t.alreadyMastered ? 'line-through text-stone-400' : 'text-stone-700'
                          }`}
                        >
                          • {t.title}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] shrink-0 ${
                            t.kind === 'review'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-indigo-50 text-indigo-700'
                          }`}
                        >
                          {t.kind === 'review' ? '复刷' : '新背'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
