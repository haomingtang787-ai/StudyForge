import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { Flashcard, QuizQuestion, StudyMaterials } from '../types';
import { RichContent } from './RichContent';

interface Props {
  materials: StudyMaterials;
  wrongQuizIds?: string[];
  isGeneratingPractice?: boolean;
  practiceError?: string | null;
  onGeneratePracticePack?: () => void;
  onUpdateFlashcardStatus: (cardId: string, status: Flashcard['status']) => void;
  onSyncQuizResults?: (wrongIds: string[], resolvedIds: string[]) => void;
  onToggleWrongQuiz?: (quizId: string, isWrong: boolean) => void;
  onExportAnki: () => void;
}

type SubTab = 'flashcards' | 'quiz' | 'cheatsheet';

function extractOptionPrefix(text: string): string | null {
  const match = text.trim().match(/^([A-Za-z])(?:\s*[\.\、\)\:：]|$)/);
  return match ? match[1].toUpperCase() : null;
}

function isMcqOptionCorrect(q: QuizQuestion, chosenOpt: string, optIndex?: number): boolean {
  if (!chosenOpt) return false;
  const trimmedChosen = chosenOpt.trim();
  const trimmedCorrect = q.correctAnswer.trim();
  if (trimmedChosen === trimmedCorrect) return true;

  const chosenPrefix = extractOptionPrefix(trimmedChosen);
  const correctPrefix = extractOptionPrefix(trimmedCorrect);
  if (chosenPrefix && correctPrefix) {
    return chosenPrefix === correctPrefix;
  }
  if (correctPrefix && typeof optIndex === 'number') {
    const idxLetter = String.fromCharCode(65 + optIndex);
    return idxLetter === correctPrefix;
  }
  return false;
}

function isMcqAnswerCorrect(q: QuizQuestion, chosenOpt: string): boolean {
  if (!chosenOpt) return false;
  const optIdx = q.options ? q.options.indexOf(chosenOpt) : -1;
  return isMcqOptionCorrect(q, chosenOpt, optIdx >= 0 ? optIdx : undefined);
}

export const MaterialsView: React.FC<Props> = ({
  materials,
  wrongQuizIds = [],
  isGeneratingPractice = false,
  practiceError = null,
  onGeneratePracticePack,
  onUpdateFlashcardStatus,
  onSyncQuizResults,
  onToggleWrongQuiz,
  onExportAnki,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('flashcards');

  // Flashcards state
  const [cardOrder, setCardOrder] = useState<string[]>(() => materials.flashcards.map((c) => c.id));
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Quiz state
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [showRefAnswers, setShowRefAnswers] = useState<Record<string, boolean>>({});

  // Cheat sheet filter
  const [termQuery, setTermQuery] = useState('');

  // Reset per-pack practice state when generatedAt changes
  useEffect(() => {
    setCardOrder(materials.flashcards.map((c) => c.id));
    setCurrentIdx(0);
    setFlipped(false);
    setAnswers({});
    setSubmitted(false);
    setShowRefAnswers({});
  }, [materials.generatedAt, materials.flashcards]);

  const activeDeck = useMemo(() => {
    const map = new Map(materials.flashcards.map((c) => [c.id, c]));
    const ordered = cardOrder.map((id) => map.get(id)).filter((c): c is Flashcard => !!c);
    return onlyUnmastered ? ordered.filter((c) => c.status !== 'known') : ordered;
  }, [materials.flashcards, cardOrder, onlyUnmastered]);

  const safeIdx = Math.min(currentIdx, Math.max(0, activeDeck.length - 1));
  const currentCard = activeDeck[safeIdx];

  // Keyboard navigation for flashcards
  useEffect(() => {
    if (subTab !== 'flashcards' || activeDeck.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.code === 'ArrowRight') {
        setFlipped(false);
        setCurrentIdx((i) => (i + 1) % activeDeck.length);
      } else if (e.code === 'ArrowLeft') {
        setFlipped(false);
        setCurrentIdx((i) => (i - 1 + activeDeck.length) % activeDeck.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [subTab, activeDeck.length]);

  const handleShuffle = () => {
    const copy = [...cardOrder];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setCardOrder(copy);
    setCurrentIdx(0);
    setFlipped(false);
  };

  const mcqQuestions = materials.quiz.filter((q) => q.type === 'mcq');
  const mcqCorrectCount = mcqQuestions.filter((q) => isMcqAnswerCorrect(q, answers[q.id] || '')).length;

  const filteredTerms = useMemo(() => {
    const q = termQuery.trim().toLowerCase();
    if (!q) return materials.cheatSheet.terms;
    return materials.cheatSheet.terms.filter((t) =>
      `${t.term} ${t.category} ${t.definition} ${t.formulaOrNote || ''}`.toLowerCase().includes(q)
    );
  }, [materials.cheatSheet.terms, termQuery]);

  const knownCardsCount = materials.flashcards.filter((c) => c.status === 'known').length;

  const isEmptyPractice =
    !materials.hasPracticePack &&
    materials.flashcards.length === 0 &&
    materials.quiz.length === 0 &&
    materials.cheatSheet.terms.length === 0;

  if (isEmptyPractice) {
    return (
      <div className="max-w-2xl mx-auto my-12 bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-4 shadow-2xs">
        <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
          <Layers className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-bold text-stone-900">
            复习资料库支持按需生成（不浪费 Token、不刷屏）
          </h3>
          <p className="text-xs text-stone-500 leading-relaxed max-w-md mx-auto">
            刚才为了不一口气倒出太多内容，只先为你准备了「分段互动精讲」「总复习提纲」和「知识点整理」。当你听完课准备巩固刷题时，点击下方按钮即可按需生成记忆闪卡、自测习题与高频速记表。
          </p>
        </div>
        {practiceError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
            {practiceError}
          </div>
        )}
        <button
          type="button"
          disabled={isGeneratingPractice}
          onClick={onGeneratePracticePack}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
        >
          {isGeneratingPractice ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              正在为你定制闪卡、习题与速记表...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              现在生成闪卡 + 自测题 + 速记表
            </>
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Sub-tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-stone-200 rounded-2xl p-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('flashcards')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              subTab === 'flashcards'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            记忆闪卡 ({materials.flashcards.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('quiz')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              subTab === 'quiz'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            自测刷题 ({materials.quiz.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('cheatsheet')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              subTab === 'cheatsheet'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            高频速记表 ({materials.cheatSheet.terms.length})
          </button>
        </div>

        {subTab === 'flashcards' && materials.flashcards.length > 0 && (
          <button
            type="button"
            onClick={onExportAnki}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-stone-700 hover:bg-stone-100 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            导出 Anki CSV
          </button>
        )}
      </div>

      {/* SUBTAB 1: FLASHCARDS */}
      {subTab === 'flashcards' && (
        <div className="space-y-5">
          {/* Controls bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <span className="text-stone-600">
                已记住 <strong className="text-emerald-700">{knownCardsCount}</strong> / {materials.flashcards.length} 张
              </span>
              <label className="inline-flex items-center gap-1.5 text-stone-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyUnmastered}
                  onChange={(e) => {
                    setOnlyUnmastered(e.target.checked);
                    setCurrentIdx(0);
                    setFlipped(false);
                  }}
                  className="rounded accent-indigo-600"
                />
                只看未掌握
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShuffle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-stone-200 text-stone-700 hover:bg-stone-50 transition cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                随机打乱
              </button>
              <span className="text-stone-400 hidden sm:inline">快捷键：空格翻面 · ←/→ 切卡</span>
            </div>
          </div>

          {activeDeck.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-14 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <div className="text-base font-bold text-stone-900">太棒了！所有闪卡都已标记为掌握</div>
              <button
                type="button"
                onClick={() => setOnlyUnmastered(false)}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
              >
                查看全部闪卡
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* 3D Flip Card */}
              <div
                onClick={() => setFlipped((f) => !f)}
                className="perspective-1000 w-full max-w-2xl mx-auto h-80 cursor-pointer select-none"
              >
                <div
                  className={`relative w-full h-full transition-transform duration-500 transform-style-3d ${
                    flipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* Front */}
                  <div className="absolute inset-0 backface-hidden bg-white border border-stone-200 rounded-3xl shadow-sm p-8 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs text-stone-400">
                      <span className="px-2.5 py-1 rounded-lg bg-stone-100 text-stone-600 font-medium">
                        {currentCard.chapter}
                      </span>
                      <span className="font-mono">
                        {safeIdx + 1} / {activeDeck.length}
                      </span>
                    </div>

                    <div className="text-center space-y-3 px-2 overflow-y-auto">
                      <div className="text-[11px] font-semibold uppercase tracking-widest text-indigo-500">
                        QUESTION / 提问
                      </div>
                      <h4 className="text-lg sm:text-xl font-bold text-stone-900 leading-relaxed break-words">
                        {currentCard.front}
                      </h4>
                    </div>

                    <div className="text-center text-xs text-stone-400">点击卡片或按空格键翻转查看答案</div>
                  </div>

                  {/* Back */}
                  <div className="absolute inset-0 backface-hidden rotate-y-180 bg-indigo-950 text-white border border-indigo-900 rounded-3xl shadow-md p-8 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs text-indigo-300">
                      <span className="font-semibold">ANSWER / 核心要点</span>
                      <span className="font-mono">
                        {safeIdx + 1} / {activeDeck.length}
                      </span>
                    </div>

                    <div className="overflow-y-auto my-2 space-y-3">
                      <p className="text-sm sm:text-base leading-relaxed whitespace-pre-line text-indigo-50 break-words">
                        {currentCard.back}
                      </p>
                      {currentCard.hint && (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 text-amber-200 text-xs">
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                          记忆提示：{currentCard.hint}
                        </div>
                      )}
                    </div>

                    <div className="text-center text-xs text-indigo-300/80">点击可翻回正面</div>
                  </div>
                </div>
              </div>

              {/* Navigation & Self-assessment */}
              <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    setCurrentIdx((safeIdx - 1 + activeDeck.length) % activeDeck.length);
                  }}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-white border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" /> 上一张
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateFlashcardStatus(currentCard.id, 'review');
                      setFlipped(false);
                      setCurrentIdx((safeIdx + 1) % activeDeck.length);
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      currentCard.status === 'review'
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    还不熟，再复习
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateFlashcardStatus(currentCard.id, 'known');
                      setFlipped(false);
                      if (onlyUnmastered) {
                        // Current item leaves activeDeck, so keeping safeIdx moves cleanly to next card
                        const nextLen = Math.max(1, activeDeck.length - 1);
                        setCurrentIdx(safeIdx >= nextLen ? 0 : safeIdx);
                      } else {
                        setCurrentIdx((safeIdx + 1) % Math.max(1, activeDeck.length));
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      currentCard.status === 'known'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    已记住
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    setCurrentIdx((safeIdx + 1) % activeDeck.length);
                  }}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-white border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  下一张 <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: PRACTICE QUIZ */}
      {subTab === 'quiz' && (
        <div className="space-y-5">
          {/* Quiz Score Header */}
          <div className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-stone-900">模拟自测习题集</h3>
              <p className="text-xs text-stone-500 mt-0.5">
                包含 {mcqQuestions.length} 道单选题与 {materials.quiz.length - mcqQuestions.length} 道主观简答题，提交后自动批改并展示解析
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              {submitted && mcqQuestions.length > 0 && (
                <div className="px-3.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-800">
                  客观题得分：{mcqCorrectCount} / {mcqQuestions.length}（
                  {Math.round((mcqCorrectCount / mcqQuestions.length) * 100)}%）
                </div>
              )}
              {submitted ? (
                <button
                  type="button"
                  onClick={() => {
                    setAnswers({});
                    setSubmitted(false);
                    setShowRefAnswers({});
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  重新作答
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(true);
                    if (onSyncQuizResults) {
                      const wrongIds: string[] = [];
                      const resolvedIds: string[] = [];
                      for (const q of mcqQuestions) {
                        if (isMcqAnswerCorrect(q, answers[q.id] || '')) {
                          resolvedIds.push(q.id);
                        } else {
                          wrongIds.push(q.id);
                        }
                      }
                      onSyncQuizResults(wrongIds, resolvedIds);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  交卷批改
                </button>
              )}
            </div>
          </div>

          {/* Question List */}
          <div className="space-y-4">
            {materials.quiz.map((q, idx) => {
              const userVal = answers[q.id] || '';
              const isCorrect =
                q.type === 'mcq' && submitted && isMcqAnswerCorrect(q, userVal);

              return (
                <div
                  key={q.id}
                  className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs print-break-inside-avoid"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-indigo-600">Q{idx + 1}</span>
                      <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 font-medium">
                        {q.type === 'mcq' ? '单选题' : '简答/分析题'}
                      </span>
                      <span className="text-stone-400">{q.chapter}</span>
                    </div>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-md font-medium ${
                        q.difficulty === 'hard'
                          ? 'bg-rose-50 text-rose-700'
                          : q.difficulty === 'medium'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {q.difficulty === 'hard' ? '进阶难度' : q.difficulty === 'medium' ? '中等难度' : '基础巩固'}
                    </span>
                  </div>

                  <div className="text-sm sm:text-base font-semibold text-stone-900 leading-relaxed">
                    <RichContent content={q.question} />
                  </div>

                  {q.type === 'mcq' && q.options ? (
                    <div className="space-y-2">
                      {q.options.map((opt, oIdx) => {
                        const selected = userVal === opt;
                        const isThisCorrect = isMcqOptionCorrect(q, opt, oIdx);

                        let cls = 'border-stone-200 bg-white hover:border-indigo-300 text-stone-800';
                        if (submitted) {
                          if (isThisCorrect) {
                            cls = 'border-emerald-500 bg-emerald-50 text-emerald-950 font-medium';
                          } else if (selected && !isThisCorrect) {
                            cls = 'border-rose-400 bg-rose-50 text-rose-900';
                          } else {
                            cls = 'border-stone-200 bg-stone-50/50 text-stone-500';
                          }
                        } else if (selected) {
                          cls = 'border-indigo-600 bg-indigo-50/70 text-indigo-950 ring-2 ring-indigo-600/15 font-medium';
                        }

                        return (
                          <button
                            key={oIdx}
                            type="button"
                            disabled={submitted}
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                            className={`w-full text-left px-4 py-3 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-3 transition cursor-pointer disabled:cursor-default ${cls}`}
                          >
                            <span>{opt}</span>
                            {submitted && isThisCorrect && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            )}
                            {submitted && selected && !isThisCorrect && (
                              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <textarea
                        rows={3}
                        value={userVal}
                        onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        placeholder="在此写下你的答题思路或关键词，完成后点击查看参考答案..."
                        className="w-full px-3.5 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
                      />
                      {!submitted && (
                        <button
                          type="button"
                          onClick={() =>
                            setShowRefAnswers((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                          }
                          className="text-xs font-medium text-indigo-600 hover:underline cursor-pointer"
                        >
                          {showRefAnswers[q.id] ? '收起参考答案' : '查看参考答案与踩分点'}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Explanation */}
                  {(submitted || showRefAnswers[q.id]) && (
                    <div
                      className={`p-4 rounded-xl text-xs leading-relaxed space-y-2 border ${
                        q.type === 'mcq'
                          ? isCorrect
                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                            : 'bg-amber-50/70 border-amber-200 text-amber-950'
                          : 'bg-indigo-50/60 border-indigo-200 text-indigo-950'
                      }`}
                    >
                      <RichContent content={`**参考答案：** ${q.correctAnswer}`} />
                      <RichContent content={`**解析：** ${q.explanation}`} />
                      {q.type === 'short_answer' && onToggleWrongQuiz && (
                        <div className="pt-2 border-t border-indigo-200/70 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-indigo-900/80">主观题自评（同步到抢救错题本）：</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onToggleWrongQuiz(q.id, false)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                !wrongQuizIds.includes(q.id)
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              思路已掌握
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleWrongQuiz(q.id, true)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                wrongQuizIds.includes(q.id)
                                  ? 'bg-rose-600 text-white border-rose-600'
                                  : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
                              }`}
                            >
                              <XCircle className="w-3 h-3" />
                              {wrongQuizIds.includes(q.id) ? '已在错题本中' : '没答上来 · 加入错题本'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBTAB 3: CHEAT SHEET */}
      {subTab === 'cheatsheet' && (
        <div className="space-y-6">
          {/* Glossary / Formulas Table */}
          <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-2xs">
            <div className="p-4 sm:p-5 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-stone-900">高频术语与核心公式速记表</h3>
                <p className="text-xs text-stone-500 mt-0.5">考前 10 分钟快速过一遍的核心定义与公式</p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={termQuery}
                  onChange={(e) => setTermQuery(e.target.value)}
                  placeholder="快速筛选术语或公式..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:border-indigo-500 focus:bg-white"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-stone-50/80 border-b border-stone-200 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    <th className="px-5 py-3 w-1/4">术语 / 公式</th>
                    <th className="px-4 py-3 w-28">所属模块</th>
                    <th className="px-4 py-3">核心释义</th>
                    <th className="px-5 py-3 w-1/4">速记要点</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-xs">
                  {filteredTerms.map((t, i) => (
                    <tr key={i} className="hover:bg-stone-50/60 transition">
                      <td className="px-5 py-3.5 font-semibold text-stone-900">{t.term}</td>
                      <td className="px-4 py-3.5">
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-600 text-[11px]">
                          {t.category}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-stone-700 leading-relaxed">{t.definition}</td>
                      <td className="px-5 py-3.5 font-mono text-indigo-700 bg-indigo-50/30">
                        {t.formulaOrNote || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Comparison Matrices */}
          {materials.cheatSheet.comparisons.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-stone-900">易混淆概念对比矩阵</h3>
              <div className="grid grid-cols-1 gap-4">
                {materials.cheatSheet.comparisons.map((cmp, cIdx) => (
                  <div
                    key={cIdx}
                    className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-2xs print-break-inside-avoid"
                  >
                    <div className="px-5 py-3.5 bg-stone-50/80 border-b border-stone-200 text-sm font-bold text-stone-900">
                      {cmp.title}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-stone-200 bg-stone-50/40 text-stone-600">
                            <th className="px-5 py-2.5 w-36 font-semibold">对比维度</th>
                            <th className="px-5 py-2.5 font-semibold text-indigo-700">{cmp.colA}</th>
                            <th className="px-5 py-2.5 font-semibold text-amber-700">{cmp.colB}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {cmp.rows.map((r, rIdx) => (
                            <tr key={rIdx}>
                              <td className="px-5 py-3 font-medium text-stone-900 bg-stone-50/30">
                                {r.aspect}
                              </td>
                              <td className="px-5 py-3 text-stone-700 leading-relaxed">{r.itemA}</td>
                              <td className="px-5 py-3 text-stone-700 leading-relaxed">{r.itemB}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
