import React, { useEffect, useRef, useState } from 'react';
import { Bot, Loader2, Maximize2, Minimize2, Send, Sparkles, Square, Trash2, User, X } from 'lucide-react';
import type { ChatMessage, LLMConfig, StudyPack } from '../types';
import { isAbortError, streamTutorReply } from '../services/llmService';
import { RichContent } from './RichContent';

interface Props {
  pack: StudyPack;
  llmConfig: LLMConfig;
  pendingPrompt?: string | null;
  onConsumePendingPrompt?: () => void;
  onUpdateChat: (messages: ChatMessage[]) => void;
  onOpenApiSettings: () => void;
  docked?: boolean;
  expanded?: boolean;
  onToggleExpand?: () => void;
  onClose?: () => void;
}

const STARTER_PROMPTS = [
  '换个生活里的比喻，讲讲这套课件里最抽象的核心概念',
  '跳出课件本身，补充讲讲这些知识在真实项目/工程里是怎么用的',
  '别光讲了，直接出 2 道能当场回答的互动小问考考我！',
  '太长不看，用 3 句话帮我速通本课最核心的逻辑主线',
];

export const TutorChatView: React.FC<Props> = ({
  pack,
  llmConfig,
  pendingPrompt,
  onConsumePendingPrompt,
  onUpdateChat,
  onOpenApiSettings,
  docked = false,
  expanded = false,
  onToggleExpand,
  onClose,
}) => {
  const [input, setInput] = useState('');
  const [teachingMode, setTeachingMode] = useState<'direct' | 'guided'>('direct');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [pack.chatHistory, sending]);

  useEffect(() => {
    if (pendingPrompt) {
      setInput(pendingPrompt);
      onConsumePendingPrompt?.();
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [pendingPrompt, onConsumePendingPrompt]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
  };

  const handleSend = async (customText?: string) => {
    const question = (customText ?? input).trim();
    if (!question || sending) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(null);
    if (!customText) setInput('');
    setSending(true);

    const userMsg: ChatMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      content: question,
      timestamp: Date.now(),
    };
    const assistantId = `msg_a_${Date.now() + 1}`;
    const placeholderAssistant: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
    };

    const baseHistory = [...pack.chatHistory, userMsg];
    onUpdateChat([...baseHistory, placeholderAssistant]);

    let latestContent = '';
    try {
      await streamTutorReply({
        config: llmConfig,
        files: pack.files,
        materials: pack.materials,
        history: pack.chatHistory,
        userQuestion: question,
        teachingMode,
        signal: controller.signal,
        onChunk: (fullText) => {
          latestContent = fullText;
          onUpdateChat([
            ...baseHistory,
            { ...placeholderAssistant, content: fullText },
          ]);
        },
      });
    } catch (err: any) {
      if (isAbortError(err)) {
        if (latestContent.trim()) {
          onUpdateChat([
            ...baseHistory,
            { ...placeholderAssistant, content: `${latestContent}\n\n_（已手动停止生成）_` },
          ]);
        } else {
          onUpdateChat(baseHistory);
        }
      } else {
        setError(err?.message || '请求大模型失败，请检查 API 配置。');
        onUpdateChat(baseHistory);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setSending(false);
    }
  };

  return (
    <div
      className={
        docked
          ? 'h-full flex flex-col bg-white'
          : 'max-w-4xl mx-auto h-[calc(100vh-7.5rem)] min-h-[500px] flex flex-col bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-2xs'
      }
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-stone-200 bg-stone-50/70 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-stone-900 truncate">AI 私教伴读</h3>
            {!docked && (
              <p className="text-[11px] text-stone-500 truncate">
                课件是主线而非上限 · 随时可要求换例子、拓展或出题
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex p-0.5 rounded-lg bg-stone-200/70 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setTeachingMode('direct')}
              className={`px-2 py-1 rounded-md transition cursor-pointer ${
                teachingMode === 'direct'
                  ? 'bg-white text-indigo-700 shadow-2xs font-semibold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
              title="直接给出直白解答，不卖关子"
            >
              直接讲透
            </button>
            <button
              type="button"
              onClick={() => setTeachingMode('guided')}
              className={`px-2 py-1 rounded-md transition cursor-pointer ${
                teachingMode === 'guided'
                  ? 'bg-white text-indigo-700 shadow-2xs font-semibold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
              title="像私教一样给线索并反问引导你自己想通"
            >
              引导提问
            </button>
          </div>
          {pack.chatHistory.length > 0 && !sending && (
            <button
              type="button"
              onClick={() => onUpdateChat([])}
              className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
              title="清空对话"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="p-1.5 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-200/70 transition cursor-pointer"
              title={expanded ? '恢复侧边栏宽度' : '加宽对话面板'}
            >
              {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-200/70 transition cursor-pointer"
              title="收起 AI 私教"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {pack.chatHistory.length === 0 && (
          <div className="py-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-stone-900">有不懂的课件概念？随时向助教追问</h4>
              <p className="text-xs text-stone-500">助教已阅读您上传的讲义与提纲，可为您举例讲解、推导公式或补充出题</p>
            </div>
          </div>
        )}

        {pack.chatHistory.map((msg) => (
          <div
            key={msg.id}
            className={`flex items-start gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
          >
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                msg.role === 'user'
                  ? 'bg-stone-800 text-white'
                  : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
            </div>
            <div
              className={`max-w-[84%] px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-indigo-600 text-white rounded-tr-sm whitespace-pre-wrap'
                  : 'bg-stone-100/90 text-stone-800 rounded-tl-sm border border-stone-200/70'
              }`}
            >
              {msg.content ? (
                msg.role === 'assistant' ? (
                  <RichContent content={msg.content} />
                ) : (
                  msg.content
                )
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs text-stone-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> 正在思考回答...
                </span>
              )}
            </div>
          </div>
        ))}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={onOpenApiSettings}
              className="underline font-semibold shrink-0 cursor-pointer"
            >
              检查 API 设置
            </button>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Starter Prompt Pills */}
      <div className="px-5 py-2.5 border-t border-stone-100 bg-stone-50/50 flex gap-2 overflow-x-auto">
        {STARTER_PROMPTS.map((p, i) => (
          <button
            key={i}
            type="button"
            disabled={sending}
            onClick={() => handleSend(p)}
            className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-stone-200 hover:border-indigo-300 hover:text-indigo-700 text-[11px] text-stone-600 transition cursor-pointer disabled:opacity-50"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Input Bar */}
      <div className="p-4 border-t border-stone-200 bg-white flex items-end gap-2.5">
        <textarea
          ref={inputRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
          placeholder="输入你的问题（Enter 发送，Shift+Enter 换行）..."
          className="flex-1 px-4 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white resize-none max-h-32"
        />
        {sending ? (
          <button
            type="button"
            onClick={handleStop}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition cursor-pointer shrink-0"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            停止
          </button>
        ) : (
          <button
            type="button"
            disabled={!input.trim()}
            onClick={() => void handleSend()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            发送
          </button>
        )}
      </div>
    </div>
  );
};
