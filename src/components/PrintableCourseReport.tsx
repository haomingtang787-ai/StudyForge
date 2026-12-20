import React from 'react';
import type { StudyPack } from '../types';
import { InlineRichText, RichContent } from './RichContent';

interface Props {
  pack: StudyPack;
}

export const PrintableCourseReport: React.FC<Props> = ({ pack }) => {
  const m = pack.materials;
  if (!m) return null;

  const priorityLabel = { critical: '核心必考', important: '重点掌握', familiar: '了解熟悉' };
  const tierLabel = {
    must_memorize: '🔥 必背压轴',
    understand_distinguish: '💡 理解辨析',
    low_priority: '📌 低频略看',
  };

  return (
    <div className="hidden print:block p-2 text-stone-900 space-y-6 text-sm leading-relaxed">
      {/* Title */}
      <header className="border-b-2 border-stone-800 pb-4 space-y-1.5">
        <h1 className="text-2xl font-bold">{pack.title || '未命名课程'} — 总复习资料</h1>
        <p className="text-xs text-stone-600">
          生成时间：{new Date(m.generatedAt).toLocaleString('zh-CN')} · 使用模型：{m.modelUsed} · 预计复习时长：
          {m.totalEstimatedHours} 小时
        </p>
      </header>

      {/* Overview */}
      <section className="space-y-2">
        <h2 className="text-lg font-bold border-b border-stone-300 pb-1">一、课程总览与备考策略</h2>
        <p>{m.courseOverview}</p>
        {m.examStrategySummary && (
          <p className="text-xs bg-stone-100 p-3 rounded border border-stone-300">
            <strong>考情研判与减负策略：</strong>
            {m.examStrategySummary}
          </p>
        )}
        {m.coreThemes.length > 0 && (
          <p className="text-xs">
            <strong>核心主线：</strong>
            {m.coreThemes.join(' · ')}
          </p>
        )}
        <p className="text-xs">
          <strong>备考建议：</strong>
          {m.studyAdvice}
        </p>
      </section>

      {/* Outline */}
      {m.outline.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold border-b border-stone-300 pb-1">二、总复习提纲</h2>
          {m.outline.map((ch, idx) => (
            <div key={ch.id} className="space-y-1.5 print-break-inside-avoid">
              <h3 className="text-base font-bold">
                {idx + 1}. {ch.title} [{priorityLabel[ch.priority]} · 约 {ch.estimatedMinutes} 分钟]
              </h3>
              <p className="text-xs text-stone-700">{ch.summary}</p>
              <ul className="list-disc list-inside text-xs space-y-1 pl-2">
                {ch.subtopics.map((sub, sIdx) => (
                  <li key={sIdx}>
                    <strong>{sub.title}</strong>：{sub.keyPoint}
                    {sub.examTip ? `（考点提示：${sub.examTip}）` : ''}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {/* Lesson Segments */}
      {m.lessonSegments && m.lessonSegments.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold border-b border-stone-300 pb-1">三、互动精讲笔记</h2>
          {m.lessonSegments.map((seg, idx) => (
            <div key={seg.id} className="space-y-2 border-l-2 border-stone-400 pl-3 print-break-inside-avoid">
              <h3 className="text-base font-bold">
                {idx + 1}. [{seg.chapter}] {seg.title}
              </h3>
              {seg.sourceQuote && (
                <p className="text-xs text-stone-600 italic">课件原句：{seg.sourceQuote}</p>
              )}
              <RichContent content={seg.explain} className="text-xs" />
              {seg.beyondSlideNote && (
                <p className="text-xs text-stone-700">
                  <strong>课件外拓展：</strong>
                  {seg.beyondSlideNote}
                </p>
              )}
              {seg.deepDiveReply && (
                <div className="text-xs bg-stone-50 p-2 rounded border border-stone-200">
                  <RichContent content={seg.deepDiveReply} />
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Recitation Items */}
      {m.recitationItems && m.recitationItems.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold border-b border-stone-300 pb-1">四、考前背诵冲刺手册</h2>
          {m.recitationItems.map((item, idx) => (
            <div key={item.id} className="p-3 border border-stone-300 rounded space-y-1.5 print-break-inside-avoid">
              <div className="font-bold text-sm">
                {idx + 1}. [{tierLabel[item.tier]}] {item.title}{' '}
                <span className="text-xs font-normal text-stone-500">({item.chapter})</span>
              </div>
              <div className="text-xs leading-relaxed">
                <InlineRichText text={item.reciteContent.replace(/\{\{([^}]+)\}\}/g, '**$1**')} />
              </div>
              {item.mnemonic && (
                <div className="text-xs text-stone-700">
                  <strong>记忆口诀：</strong>
                  <InlineRichText text={item.mnemonic} />
                </div>
              )}
              {item.scoringPoints.length > 0 && (
                <div className="text-xs text-stone-700">
                  <strong>踩分点：</strong>
                  {item.scoringPoints.join('；')}
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Knowledge Points */}
      {m.knowledgePoints.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold border-b border-stone-300 pb-1">五、核心知识点卡片</h2>
          {m.knowledgePoints.map((kp) => (
            <div key={kp.id} className="p-3 border border-stone-300 rounded space-y-1.5 print-break-inside-avoid">
              <div className="font-bold text-sm">
                [{kp.chapter}] {kp.title}
              </div>
              <div className="text-xs font-medium">{kp.summary}</div>
              <RichContent content={kp.details} className="text-xs" />
              {kp.formulaOrExample && (
                <pre className="text-xs bg-stone-100 p-2 rounded border border-stone-200 whitespace-pre-wrap">
                  {kp.formulaOrExample}
                </pre>
              )}
              {kp.commonPitfalls && (
                <div className="text-xs text-stone-700">
                  <strong>易错避坑：</strong>
                  {kp.commonPitfalls}
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Exam Prediction */}
      {m.examPrediction && m.examPrediction.hotspots.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold border-b border-stone-300 pb-1">六、真题交叉押题报告</h2>
          <p className="text-xs">{m.examPrediction.summary}</p>
          {m.examPrediction.hotspots.map((hot, idx) => (
            <div key={hot.id} className="p-3 border border-stone-300 rounded space-y-1.5 print-break-inside-avoid">
              <div className="font-bold text-sm">
                TOP {idx + 1}. {hot.topic}（{hot.frequencyLabel} · {hot.chapter}）
              </div>
              <div className="text-xs">
                <strong>命题套路：</strong>
                {hot.examPattern}
              </div>
              <div className="text-xs">
                <strong>模拟押题：</strong>
                <RichContent content={hot.predictedQuestion} />
              </div>
              <div className="text-xs text-stone-700">
                <strong>参考思路：</strong>
                <RichContent content={hot.referenceOutline} />
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Cheat Sheet & Quiz */}
      {(m.cheatSheet.terms.length > 0 || m.quiz.length > 0) && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold border-b border-stone-300 pb-1">七、高频速记与自测习题</h2>
          {m.cheatSheet.terms.length > 0 && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-400">
                  <th className="py-1.5 pr-3">术语 / 公式</th>
                  <th className="py-1.5 pr-3">模块</th>
                  <th className="py-1.5 pr-3">释义</th>
                  <th className="py-1.5">速记要点</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {m.cheatSheet.terms.map((t, i) => (
                  <tr key={i}>
                    <td className="py-1.5 pr-3 font-semibold">{t.term}</td>
                    <td className="py-1.5 pr-3">{t.category}</td>
                    <td className="py-1.5 pr-3">{t.definition}</td>
                    <td className="py-1.5">{t.formulaOrNote || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {m.quiz.length > 0 && (
            <div className="space-y-3">
              {m.quiz.map((q, idx) => (
                <div key={q.id} className="p-3 border border-stone-300 rounded space-y-1 print-break-inside-avoid text-xs">
                  <div className="font-bold">
                    Q{idx + 1}. [{q.type === 'mcq' ? '单选' : '简答'}] <RichContent content={q.question} />
                  </div>
                  {q.options && (
                    <ul className="pl-3 space-y-0.5">
                      {q.options.map((opt, oIdx) => (
                        <li key={oIdx}>{opt}</li>
                      ))}
                    </ul>
                  )}
                  <div>
                    <RichContent content={`**参考答案：** ${q.correctAnswer}`} />
                  </div>
                  <div className="text-stone-700">
                    <RichContent content={`**解析：** ${q.explanation}`} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
