import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  MicOff,
  Send,
  Shuffle,
  Sparkles,
  Square,
  Trophy,
} from 'lucide-react';
import type { FeynmanResult, LLMConfig, StudyMaterials } from '../types';
import { gradeFeynmanRecall, isAbortError } from '../services/llmService';

interface Props {
  materials: StudyMaterials;
  llmConfig: LLMConfig;
  onMarkItemMastered?: (id: string, source: 'recitation' | 'knowledge') => void;
  onRecordFeynmanWeak?: (id: string, isWeak: boolean) => void;
  onOpenApiSettings: () => void;
}

interface RecallTopic {
  id: string;
  source: 'recitation' | 'knowledge';
  chapter: string;
  title: string;
  referenceContent: string;
  scoringPoints: string[];
  hint?: string;
}

export const FeynmanRecallView: React.FC<Props> = ({
  materials,
  llmConfig,
  onMarkItemMastered,
  onRecordFeynmanWeak,
  onOpenApiSettings,
}) => {
  const topics: RecallTopic[] = useMemo(() => {
    if (materials.recitationItems && materials.recitationItems.length > 0) {
      return materials.recitationItems.map((r) => ({
        id: r.id,
        source: 'recitation',
        chapter: r.chapter,
        title: r.title,
        referenceContent: r.reciteContent,
        scoringPoints: r.scoringPoints,
        hint: r.mnemonic,
      }));
    }
    return materials.knowledgePoints.map((kp) => ({
      id: kp.id,
      source: 'knowledge',
      chapter: kp.chapter,
      title: kp.title,
      referenceContent: `${kp.summary}\n${kp.details}`,
      scoringPoints: kp.tags,
      hint: kp.commonPitfalls,
    }));
  }, [materials]);

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [studentText, setStudentText] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [result, setResult] = useState<FeynmanResult | null>(null);
  const recognitionRef = useRef<any>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      abortRef.current?.abort();
    };
  }, []);

  const currentTopic = topics[Math.min(selectedIdx, Math.max(0, topics.length - 1))];

  const stopActiveSession = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
    }
    abortRef.current?.abort();
    abortRef.current = null;
    setGrading(false);
  };

  const handleRandomTopic = () => {
    if (topics.length <= 1) return;
    stopActiveSession();
    let next = selectedIdx;
    while (next === selectedIdx) {
      next = Math.floor(Math.random() * topics.length);
    }
    setSelectedIdx(next);
    setStudentText('');
    setResult(null);
    setShowHint(false);
    setGradeError(null);
    setSpeechError(null);
  };

  const toggleSpeech = () => {
    setSpeechError(null);
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSpeechError('当前浏览器暂不支持原生语音识别（建议使用 Chrome / Edge），请直接打字复述。');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'zh-CN';
      recognition.continuous = true;
      recognition.interimResults = false;

      recognition.onresult = (event: any) => {
        let added = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            added += event.results[i][0].transcript;
          }
        }
        if (added) {
          setStudentText((prev) => (prev ? `${prev}${added}` : added));
        }
      };

      recognition.onerror = (event: any) => {
        setListening(false);
        setSpeechError(`语音识别中断（${event.error || '请检查麦克风权限'}），也可直接打字输入。`);
      };

      recognition.onend = () => {
        setListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    } catch {
      setSpeechError('无法启动麦克风语音识别，请直接打字复述。');
      setListening(false);
    }
  };

  const handleSubmit = async () => {
    if (!currentTopic || !studentText.trim() || grading) return;
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setGrading(true);
    setGradeError(null);
    setResult(null);

    try {
      const res = await gradeFeynmanRecall({
        config: llmConfig,
        topicTitle: currentTopic.title,
        referenceContent: currentTopic.referenceContent,
        scoringPoints: currentTopic.scoringPoints,
        studentExplanation: studentText.trim(),
        signal: controller.signal,
      });
      setResult(res);
      if (onRecordFeynmanWeak) {
        onRecordFeynmanWeak(currentTopic.id, res.score < 75);
      }
    } catch (err: any) {
      if (!isAbortError(err)) {
        setGradeError(err?.message || '评估失败，请检查 API 配置。');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setGrading(false);
    }
  };

  if (topics.length === 0) {
    return (
      <div className="max-w-2xl mx-auto my-12 bg-white border border-stone-200 rounded-2xl p-8 text-center text-sm text-stone-500">
        请先生成「背诵手册」或「知识点整理」，即可开启费曼复述抽查！
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Topic Selector Header */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="space-y-0.5">
          <h3 className="text-sm font-bold text-stone-900">费曼复述抽查（盲讲检测真掌握）</h3>
          <p className="text-xs text-stone-500">
            合上背诵稿，用自己的大白话打字或开口讲一遍，AI 专门揪出你漏掉的考场踩分点和逻辑漏洞。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedIdx}
            onChange={(e) => {
              stopActiveSession();
              setSelectedIdx(Number(e.target.value));
              setStudentText('');
              setResult(null);
              setShowHint(false);
              setGradeError(null);
              setSpeechError(null);
            }}
            className="px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-700 max-w-[260px] truncate"
          >
            {topics.map((t, idx) => (
              <option key={t.id} value={idx}>
                {idx + 1}. {t.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleRandomTopic}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            随机抽一题
          </button>
        </div>
      </div>

      {/* Blind Recall Card */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
            当前抽查 · {currentTopic.chapter}
          </span>
          {currentTopic.hint && (
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-indigo-600 cursor-pointer"
            >
              {showHint ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showHint ? '隐藏口诀提示' : '卡壳了？偷看一句口诀提示'}
            </button>
          )}
        </div>

        <h4 className="text-lg font-bold text-stone-900">
          请用你自己的话讲清楚：「{currentTopic.title}」
        </h4>

        {showHint && currentTopic.hint && (
          <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            <strong>提示：</strong>
            {currentTopic.hint}
          </div>
        )}

        <div className="space-y-2">
          <textarea
            rows={5}
            value={studentText}
            onChange={(e) => setStudentText(e.target.value)}
            placeholder="假装你正在给没学过这门课的室友讲这个知识点，直接打字或点下方「语音口述」..."
            className="w-full px-4 py-3 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white resize-y"
          />

          {speechError && (
            <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
              {speechError}
            </div>
          )}

          {gradeError && (
            <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl flex items-center justify-between gap-2">
              <span>{gradeError}</span>
              <button
                type="button"
                onClick={onOpenApiSettings}
                className="underline font-semibold shrink-0 cursor-pointer"
              >
                去配置 API
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={toggleSpeech}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                listening
                  ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
                  : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
              }`}
            >
              {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-rose-600" />}
              {listening ? '正在听你口述（点击停止）' : '语音口述（中文转文字）'}
            </button>

            {grading ? (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  AI 正在对照踩分点批改...
                </span>
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    abortRef.current = null;
                    setGrading(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  停止批改
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!studentText.trim()}
                onClick={handleSubmit}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                交卷让私教挑毛病
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Grading Result */}
      {result && (
        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-stone-100">
            <div className="flex items-center gap-3">
              <div
                className={`w-14 h-14 rounded-2xl flex flex-col items-center justify-center font-mono font-bold ${
                  result.score >= 80
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : result.score >= 60
                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                }`}
              >
                <span className="text-xl leading-none">{result.score}</span>
                <span className="text-[10px] font-normal mt-0.5">分</span>
              </div>
              <div>
                <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  费曼复述诊断报告
                </div>
                <p className="text-xs text-stone-600 mt-0.5">{result.encouragement}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {onMarkItemMastered && (
                <button
                  type="button"
                  onClick={() => {
                    onMarkItemMastered(currentTopic.id, currentTopic.source);
                    onRecordFeynmanWeak?.(currentTopic.id, false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  标为已掌握
                </button>
              )}
              <button
                type="button"
                onClick={handleRandomTopic}
                className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold cursor-pointer"
              >
                抽查下一题 →
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-2">
              <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                已命中的考场踩分点
              </div>
              {result.hitPoints.length > 0 ? (
                <ul className="space-y-1 text-emerald-950 list-disc list-inside">
                  {result.hitPoints.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-emerald-800/80">暂未命中明确关键词，可以结合下方润色版再试一次。</p>
              )}
            </div>

            <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200/80 space-y-2">
              <div className="font-bold text-rose-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                遗漏的关键点（考场易扣分）
              </div>
              {result.missedPoints.length > 0 ? (
                <ul className="space-y-1 text-rose-950 list-disc list-inside">
                  {result.missedPoints.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-rose-800/80">核心踩分点全部覆盖，非常扎实！</p>
              )}
            </div>
          </div>

          {result.logicGaps && (
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 leading-relaxed">
              <strong>逻辑与表述诊断：</strong>
              {result.logicGaps}
            </div>
          )}

          {result.polishedVersion && (
            <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 text-xs text-indigo-950 leading-relaxed space-y-1">
              <div className="font-bold text-indigo-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                考场满分润色参考版
              </div>
              <p className="text-sm text-stone-800 leading-relaxed">{result.polishedVersion}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
