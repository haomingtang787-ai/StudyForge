import type {
  ChatMessage,
  ExamPredictionReport,
  FeynmanResult,
  LLMConfig,
  LessonSegment,
  ProviderPreset,
  RecitationItem,
  StudyMaterials,
  StudyMode,
  UploadedFile,
} from '../types';
import {
  computeExamCoursewareHeatmap,
  selectRelevantCoursewareContext,
  splitFileIntoPages,
} from './heatmapService';

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    badge: '性价比推荐',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    supportsVision: false,
    requiresKey: true,
    docHint: '可在 DeepSeek 开放平台创建并管理 API Key',
    apiKeyUrl: 'https://platform.deepseek.com/api_keys',
    apiKeyLinkLabel: '前往 DeepSeek 获取 API Key',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    badge: '支持视觉',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    supportsVision: true,
    requiresKey: true,
    docHint: '支持 PDF/PPT 文字及图片课件直接识别',
    apiKeyUrl: 'https://platform.openai.com/api-keys',
    apiKeyLinkLabel: '前往 OpenAI 获取 API Key',
  },
  {
    id: 'dashscope',
    name: '通义千问 (阿里云)',
    badge: '国内直连',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    suggestedModels: ['qwen-plus', 'qwen-max', 'qwen-turbo', 'qwen-vl-max'],
    supportsVision: true,
    requiresKey: true,
    docHint: '阿里云百炼平台 OpenAI 兼容接口',
    apiKeyUrl: 'https://bailian.console.aliyun.com/?apiKey=1#/api-key',
    apiKeyLinkLabel: '前往阿里云百炼获取 API Key',
  },
  {
    id: 'siliconflow',
    name: '硅基流动 SiliconFlow',
    badge: '多模型聚合',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
    suggestedModels: ['deepseek-ai/DeepSeek-V3', 'Qwen/Qwen2.5-72B-Instruct', 'Qwen/Qwen2.5-VL-72B-Instruct'],
    supportsVision: true,
    requiresKey: true,
    docHint: '支持 DeepSeek、Qwen 等主流开源模型',
    apiKeyUrl: 'https://cloud.siliconflow.cn/account/ak',
    apiKeyLinkLabel: '前往硅基流动获取 API Key',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    badge: '长文本/视觉',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro'],
    supportsVision: true,
    requiresKey: true,
    docHint: '超长上下文，非常适合整本教材和大量 PPT',
    apiKeyUrl: 'https://aistudio.google.com/apikey',
    apiKeyLinkLabel: '前往 Google AI Studio 获取 API Key',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    badge: '全球聚合',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    suggestedModels: ['openai/gpt-4o-mini', 'google/gemini-2.5-flash', 'anthropic/claude-3.7-sonnet'],
    supportsVision: true,
    requiresKey: true,
    docHint: '一个 Key 调用全球各大模型',
    apiKeyUrl: 'https://openrouter.ai/keys',
    apiKeyLinkLabel: '前往 OpenRouter 获取 API Key',
  },
  {
    id: 'ollama',
    name: '本地 Ollama',
    badge: '完全离线',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:7b',
    suggestedModels: ['qwen2.5:7b', 'qwen2.5:14b', 'llama3.2'],
    supportsVision: false,
    requiresKey: false,
    docHint: '本地运行无需 API Key，隐私 100% 留存本机',
    apiKeyUrl: 'https://ollama.com/download',
    apiKeyLinkLabel: '下载 / 查看 Ollama 官网',
  },
  {
    id: 'custom',
    name: '自定义 OpenAI 兼容',
    badge: '任意中转站',
    baseUrl: 'https://api.example.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: [],
    supportsVision: true,
    requiresKey: true,
    docHint: '支持任何兼容 /v1/chat/completions 协议的服务商',
  },
];

export const DEFAULT_LLM_CONFIG: LLMConfig = {
  providerId: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  temperature: 0.3,
  maxTokens: 6144,
  useLocalProxy: true,
  visionEnabled: true,
  keyStorage: 'session',
};

export function sanitizeSecretError(message: string): string {
  return String(message || '请求失败')
    .replace(/sk-[a-zA-Z0-9_-]{8,}/g, 'sk-***REDACTED***')
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, 'AIza***REDACTED***')
    .replace(/Bearer\s+[^\s"']+/gi, 'Bearer ***REDACTED***')
    .replace(/([?&](?:api_?key|key|token)=)[^&\s"']+/gi, '$1***REDACTED***');
}

export function isVisionModelSupported(config: LLMConfig): boolean {
  if (!config.visionEnabled) return false;
  const preset = PROVIDER_PRESETS.find((p) => p.id === config.providerId);
  if (preset?.supportsVision) return true;
  // Allow explicit VL/vision model names even under text-default presets (e.g. Ollama qwen2.5vl)
  return /\b(vl|vision|llava|minicpm|gpt-4o|gpt-4\.1|gemini|claude-3|claude-4)\b|-vl\b/i.test(
    config.model || ''
  );
}

export function isAbortError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      ('name' in err && (err as { name?: string }).name === 'AbortError')
  );
}

export const STUDY_MODE_META: Record<
  StudyMode,
  { label: string; desc: string; promptGuide: string }
> = {
  exam_sprint: {
    label: '期末突击模式',
    desc: '直击高频考点、精炼总结、标注必考权重与避坑点',
    promptGuide: '以高效期末突击为目标，突出高频考点、核心结论、常见考法与易错陷阱，语言精炼直击得分点。',
  },
  deep_study: {
    label: '深度学习模式',
    desc: '注重概念脉络、原理推导、案例剖析与知识串联',
    promptGuide: '以深度理解与知识建构为目标，详细解释底层原理、逻辑推导过程、前后章节联系以及生动示例。',
  },
  graduate_exam: {
    label: '考研/进阶精讲',
    desc: '高标准严谨剖析、覆盖边界条件与综合性难题',
    promptGuide: '以考研/高阶考核为标准，强调定义严谨性、定理条件、易混淆点对比以及具有一定难度的综合应用题。',
  },
  bilingual: {
    label: '中英双语对照',
    desc: '保留核心专业英文术语，适合全英文课件与双语课程',
    promptGuide: '使用清晰中文进行讲解，但所有核心专业术语、定理名称与关键概念均附带规范英文原词（中英对照）。',
  },
};

function buildEndpointUrl(baseUrl: string): string {
  const cleaned = baseUrl.trim().replace(/\/+$/, '');
  if (cleaned.endsWith('/chat/completions')) return cleaned;
  return `${cleaned}/chat/completions`;
}

function buildModelsEndpointUrl(baseUrl: string): string {
  const cleaned = baseUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '');
  if (cleaned.endsWith('/models')) return cleaned;
  return `${cleaned}/models`;
}

function assertApiConfigured(config: LLMConfig, customMsg?: string) {
  const preset = PROVIDER_PRESETS.find((p) => p.id === config.providerId);
  if ((preset?.requiresKey ?? true) && !config.apiKey.trim()) {
    throw new Error(customMsg || '请先在右上角「API 设置」中配置您的大模型 API Key。');
  }
}

export function isElectronRuntime(): boolean {
  return Boolean(typeof window !== 'undefined' && window.studyForgeElectron?.isElectron);
}

const LOCAL_PROXY_UNAVAILABLE_MSG =
  '本地代理接口 /api/llm-proxy 不可用（可能处于纯静态部署环境）。请在右上角「API 设置」中取消勾选“启用内置本地代理防跨域”后再试。';

async function fetchViaElectronBridge(
  payload: {
    targetUrl: string;
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: Record<string, any>;
    stream?: boolean;
  },
  signal?: AbortSignal
): Promise<Response> {
  const bridge = window.studyForgeElectron;
  if (!bridge) throw new Error('桌面端通信桥接未初始化');
  if (signal?.aborted) {
    throw new DOMException('已停止生成', 'AbortError');
  }

  if (!payload.stream) {
    return new Promise<Response>((resolve, reject) => {
      const onAbort = () => reject(new DOMException('已停止生成', 'AbortError'));
      signal?.addEventListener('abort', onAbort, { once: true });
      bridge
        .requestLlm({
          targetUrl: payload.targetUrl,
          method: payload.method || 'POST',
          headers: payload.headers,
          body: payload.body,
        })
        .then((res) => {
          signal?.removeEventListener('abort', onAbort);
          resolve(
            new Response(res.bodyText, {
              status: res.status,
              headers: { 'Content-Type': res.contentType || 'application/json' },
            })
          );
        })
        .catch((err) => {
          signal?.removeEventListener('abort', onAbort);
          reject(err);
        });
    });
  }

  return new Promise<Response>((resolve, reject) => {
    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    let headResolved = false;
    let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
    let stopStream: (() => void) | null = null;

    const cleanupAbort = () => {
      signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      stopStream?.();
      if (!headResolved) {
        reject(new DOMException('已停止生成', 'AbortError'));
      } else {
        try {
          streamController?.error(new DOMException('已停止生成', 'AbortError'));
        } catch {
          // already closed
        }
      }
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        streamController = controller;
      },
      cancel() {
        cleanupAbort();
        stopStream?.();
      },
    });

    stopStream = bridge.startStreamLlm(
      {
        requestId,
        targetUrl: payload.targetUrl,
        method: 'POST',
        headers: payload.headers,
        body: payload.body,
      },
      {
        onHead: (head) => {
          headResolved = true;
          resolve(
            new Response(stream, {
              status: head.status,
              headers: { 'Content-Type': head.contentType || 'text/event-stream' },
            })
          );
        },
        onChunk: (chunk) => {
          try {
            streamController?.enqueue(chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk));
          } catch {
            // ignore closed stream
          }
        },
        onEnd: () => {
          cleanupAbort();
          try {
            streamController?.close();
          } catch {
            // ignore already closed
          }
        },
        onError: (msg) => {
          cleanupAbort();
          const err = new Error(msg);
          if (!headResolved) {
            reject(err);
          } else {
            try {
              streamController?.error(err);
            } catch {
              // ignore
            }
          }
        },
      }
    );
  });
}

async function fetchViaLocalProxy(
  payload: {
    targetUrl: string;
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: Record<string, any>;
    stream?: boolean;
  },
  signal?: AbortSignal
): Promise<Response> {
  if (isElectronRuntime()) {
    return fetchViaElectronBridge(payload, signal);
  }
  const res = await fetch('/api/llm-proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      targetUrl: payload.targetUrl,
      method: payload.method,
      headers: payload.headers,
      body: payload.body,
    }),
  });
  const contentType = res.headers.get('content-type') || '';
  if (
    res.status === 404 ||
    res.status === 405 ||
    contentType.includes('text/html')
  ) {
    throw new Error(LOCAL_PROXY_UNAVAILABLE_MSG);
  }
  return res;
}

export async function fetchAvailableModels(
  config: LLMConfig,
  signal?: AbortSignal
): Promise<{ ok: boolean; models: string[]; message: string }> {
  const targetUrl = buildModelsEndpointUrl(config.baseUrl);
  const headers: Record<string, string> = {};
  if (config.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${config.apiKey.trim()}`;
  }

  try {
    const res =
      config.useLocalProxy || isElectronRuntime()
        ? await fetchViaLocalProxy(
            {
              targetUrl,
              method: 'GET',
              headers,
            },
            signal
          )
        : await fetch(targetUrl, {
            method: 'GET',
            headers,
            signal,
          });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg = sanitizeSecretError(data?.error?.message || data?.error || `HTTP ${res.status}`);
      return {
        ok: false,
        models: [],
        message: `拉取模型列表失败：${errMsg}`,
      };
    }

    const rawList: any[] = Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.models)
      ? data.models
      : Array.isArray(data)
      ? data
      : [];

    const ids = Array.from(
      new Set(
        rawList
          .map((item) => {
            if (typeof item === 'string') return item;
            const rawId = item?.id || item?.name || '';
            return String(rawId).replace(/^models\//, '');
          })
          .filter((id) => id.trim().length > 0)
      )
    ).sort((a, b) => a.localeCompare(b));

    if (ids.length === 0) {
      return {
        ok: false,
        models: [],
        message: '接口连接成功，但未返回可用模型列表，您可手动输入模型名称。',
      };
    }

    return {
      ok: true,
      models: ids,
      message: `已成功拉取 ${ids.length} 个可用模型`,
    };
  } catch (err: any) {
    return {
      ok: false,
      models: [],
      message: `拉取异常：${sanitizeSecretError(err?.message || '请检查 Base URL、API Key 或开启本地代理')}`,
    };
  }
}

function isOpenAIReasoningModel(model: string): boolean {
  return /^(?:openai\/)?(?:o1|o3|o4|gpt-5)(?:[-_.]|$)/i.test((model || '').trim());
}

function normalizeChatPayload(
  config: LLMConfig,
  payload: Record<string, any>
): Record<string, any> {
  if (!isOpenAIReasoningModel(config.model)) {
    return payload;
  }
  const next: Record<string, any> = { ...payload };
  if ('max_tokens' in next) {
    next.max_completion_tokens = next.max_tokens;
    delete next.max_tokens;
  }
  if ('temperature' in next) {
    delete next.temperature;
  }
  return next;
}

async function postChatCompletion(
  config: LLMConfig,
  payload: Record<string, any>,
  signal?: AbortSignal
): Promise<Response> {
  const targetUrl = buildEndpointUrl(config.baseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${config.apiKey.trim()}`;
  }
  const normalizedPayload = normalizeChatPayload(config, payload);

  if (config.useLocalProxy || isElectronRuntime()) {
    return fetchViaLocalProxy(
      {
        targetUrl,
        headers,
        body: normalizedPayload,
        stream: Boolean(normalizedPayload.stream),
      },
      signal
    );
  }

  return fetch(targetUrl, {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify(normalizedPayload),
  });
}

function tryParseJsonCandidate(candidate: string): { ok: true; value: any } | { ok: false } {
  const attempts = [
    candidate,
    // Remove trailing commas before closing } or ]
    candidate.replace(/,\s*([}\]])/g, '$1'),
  ];
  for (const text of attempts) {
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch {
      // try next
    }
  }
  return { ok: false };
}

function extractBalancedJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }
  return null;
}

function extractJsonFromText(raw: string, finishReason?: string): any {
  // Strip <think>...</think> reasoning blocks emitted by reasoning models
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

  const direct = tryParseJsonCandidate(cleaned);
  if (direct.ok) return direct.value;

  // Try all markdown code fences
  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(cleaned)) !== null) {
    const parsed = tryParseJsonCandidate(match[1].trim());
    if (parsed.ok) return parsed.value;
  }

  // Extract balanced outermost JSON object
  const balanced = extractBalancedJsonObject(cleaned);
  if (balanced) {
    const parsed = tryParseJsonCandidate(balanced);
    if (parsed.ok) return parsed.value;
  }

  if (finishReason === 'length') {
    throw new Error(
      '模型输出因达到 Max Tokens 上限被截断，导致 JSON 不完整。请在右上角「API 设置」中调大 Max Tokens（建议 8192 及以上）后重试。'
    );
  }
  throw new Error('模型返回内容不是有效的 JSON 格式，请重试或更换指令遵循能力更强的模型。');
}

export async function testLLMConnection(
  config: LLMConfig
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const start = performance.now();
  try {
    const res = await postChatCompletion(config, {
      model: config.model,
      messages: [{ role: 'user', content: '请只回复"连接成功"四个字。' }],
      max_tokens: 20,
      temperature: 0,
    });

    const latencyMs = Math.round(performance.now() - start);
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const errMsg = sanitizeSecretError(data?.error?.message || data?.error || `HTTP ${res.status}`);
      return { ok: false, latencyMs, message: `连接失败：${errMsg}` };
    }

    const reply = data?.choices?.[0]?.message?.content?.trim() || 'OK';
    return { ok: true, latencyMs, message: `连接成功 (${latencyMs}ms)：${reply}` };
  } catch (err: any) {
    const latencyMs = Math.round(performance.now() - start);
    return {
      ok: false,
      latencyMs,
      message: `请求异常：${sanitizeSecretError(err?.message || '请检查网络、Base URL 或开启本地代理')}`,
    };
  }
}

function hasLocalOcrText(file: UploadedFile): boolean {
  return Boolean(
    file.extractedText &&
      (/本机(?:离线)?\s*OCR/.test(file.extractedText) ||
        (!file.isScannedPdf && file.kind !== 'image'))
  );
}

function buildSourceContentBlocks(
  files: UploadedFile[],
  config: LLMConfig,
  maxChars = 48000
): { textContext: string; imageUrls: string[] } {
  const enabledFiles = files.filter((f) => f.enabled && f.status === 'ready');
  const allowVision = isVisionModelSupported(config);
  const textParts: string[] = [];
  const imageUrls: string[] = [];

  const textEligible = enabledFiles.filter(
    (f) =>
      (!(f.kind === 'image' && f.imageDataUrl) && !(f.isScannedPdf && f.pageImages?.length)) ||
      hasLocalOcrText(f)
  );
  const perFileCap =
    textEligible.length > 1
      ? Math.max(2500, Math.floor(maxChars / textEligible.length))
      : maxChars;

  let remaining = maxChars;
  for (const f of enabledFiles) {
    const hasOcr = hasLocalOcrText(f);

    if (f.kind === 'image' && f.imageDataUrl) {
      if (allowVision) {
        imageUrls.push(f.imageDataUrl);
      }
      if (hasOcr && remaining > 0) {
        const budget = Math.min(remaining, Math.max(perFileCap, Math.min(remaining, f.extractedText.length)));
        const snippet = f.extractedText.slice(0, budget);
        remaining -= snippet.length;
        textParts.push(`=== 图片课件（含本机 OCR）：《${f.name}》 ===\n${snippet}`);
      } else if (allowVision) {
        textParts.push(`【图片课件：${f.name}】`);
      } else {
        textParts.push(`【图片课件：${f.name}（当前模型不支持视觉识图或已关闭识图，且无本机 OCR 文本，跳过图像内容）】`);
      }
      continue;
    }

    if (f.isScannedPdf && f.pageImages && f.pageImages.length > 0) {
      if (allowVision) {
        imageUrls.push(...f.pageImages);
      }
      if (hasOcr && remaining > 0) {
        const budget = Math.min(remaining, Math.max(perFileCap, Math.min(remaining, f.extractedText.length)));
        const snippet = f.extractedText.slice(0, budget);
        remaining -= snippet.length;
        const truncatedNote = f.extractedText.length > snippet.length ? '\n...(该文件部分内容过长已截断)...' : '';
        textParts.push(`=== 扫描版 PDF（本机 OCR 文本）：《${f.name}》 ===\n${snippet}${truncatedNote}`);
      } else if (allowVision) {
        textParts.push(`【扫描版 PDF：《${f.name}》（共 ${f.pageImages.length} 页已转为图像附在消息中，请直接识图读取其中文字、公式和题目）】`);
      } else {
        textParts.push(`【扫描版 PDF：《${f.name}》（当前模型不支持多模态视觉识图，且无本机 OCR 文本，无法读取图像内容）】`);
      }
      continue;
    }

    if (remaining <= 0) break;
    const budget = Math.min(remaining, Math.max(perFileCap, Math.min(remaining, f.extractedText.length)));
    const snippet = f.extractedText.slice(0, budget);
    remaining -= snippet.length;
    const truncatedNote = f.extractedText.length > snippet.length ? '\n...(该文件部分内容过长已截断)...' : '';
    textParts.push(`=== 资料来源：《${f.name}》 ===\n${snippet}${truncatedNote}`);
  }

  return {
    textContext: textParts.join('\n\n'),
    imageUrls,
  };
}

function buildUserMessage(promptText: string, imageUrls: string[]): any {
  if (imageUrls.length === 0) {
    return { role: 'user', content: promptText };
  }
  const content: any[] = [{ type: 'text', text: promptText }];
  for (const url of imageUrls.slice(0, 10)) {
    content.push({
      type: 'image_url',
      image_url: { url },
    });
  }
  return { role: 'user', content };
}

async function callJsonStage(
  config: LLMConfig,
  systemPrompt: string,
  userPrompt: string,
  imageUrls: string[],
  signal?: AbortSignal
): Promise<any> {
  const res = await postChatCompletion(
    config,
    {
      model: config.model,
      temperature: config.temperature,
      max_tokens: config.maxTokens,
      messages: [
        { role: 'system', content: systemPrompt },
        buildUserMessage(userPrompt, imageUrls),
      ],
    },
    signal
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = sanitizeSecretError(data?.error?.message || data?.error || `HTTP ${res.status}`);
    throw new Error(`大模型 API 返回错误：${errMsg}`);
  }

  const choice = data?.choices?.[0];
  const content = choice?.message?.content;
  if (!content) {
    throw new Error('大模型返回内容为空，请检查模型名称与配额。');
  }

  return extractJsonFromText(content, choice?.finish_reason);
}

/**
 * Smart multi-file context builder for full-course uploads.
 * If total text fits comfortably within 38,000 chars, returns direct text.
 * If an entire semester of slides exceeds 38,000 chars, splits oversized files and
 * digests all batches so late chapters are never silently truncated.
 */
async function prepareFullCourseContext(params: {
  config: LLMConfig;
  files: UploadedFile[];
  onProgress?: (stageText: string, percent: number) => void;
  signal?: AbortSignal;
}): Promise<{ textContext: string; imageUrls: string[] }> {
  const { config, files, onProgress, signal } = params;
  const enabledFiles = files.filter((f) => f.enabled && f.status === 'ready');
  const allowVision = isVisionModelSupported(config);
  const totalChars = enabledFiles.reduce((sum, f) => {
    const isVisualOnly = (f.kind === 'image' || f.isScannedPdf) && !hasLocalOcrText(f);
    return sum + (isVisualOnly ? 0 : f.extractedText.length);
  }, 0);

  if (totalChars <= 38000) {
    return buildSourceContentBlocks(enabledFiles, config, 42000);
  }

  const imageUrls: string[] = [];
  const batches: string[][] = [];
  let currentBatch: string[] = [];
  let currentLen = 0;

  const pushChunk = (chunkText: string) => {
    if (currentLen + chunkText.length > 24000 && currentBatch.length > 0) {
      batches.push(currentBatch);
      currentBatch = [];
      currentLen = 0;
    }
    currentBatch.push(chunkText);
    currentLen += chunkText.length;
  };

  for (const f of enabledFiles) {
    if (f.kind === 'image' && f.imageDataUrl) {
      if (allowVision) imageUrls.push(f.imageDataUrl);
      if (!hasLocalOcrText(f)) continue;
    }
    if (f.isScannedPdf && f.pageImages && f.pageImages.length > 0) {
      if (allowVision) imageUrls.push(...f.pageImages);
      if (!hasLocalOcrText(f)) continue;
    }

    // Split very large single documents (>24,000 chars) into multiple ~22,000 char segments
    const raw = f.extractedText;
    if (raw.length <= 22000) {
      pushChunk(`=== 《${f.name}》 ===\n${raw}`);
    } else {
      for (let offset = 0; offset < raw.length; offset += 22000) {
        const partIdx = Math.floor(offset / 22000) + 1;
        pushChunk(`=== 《${f.name}》（第 ${partIdx} 部分） ===\n${raw.slice(offset, offset + 22000)}`);
      }
    }
  }
  if (currentBatch.length > 0) batches.push(currentBatch);

  if (batches.length === 0) {
    return { textContext: '', imageUrls };
  }

  const digests: string[] = [];
  for (let i = 0; i < batches.length; i++) {
    if (signal?.aborted) {
      throw new DOMException('已取消生成', 'AbortError');
    }
    const pct = 10 + Math.round(((i + 1) / batches.length) * 38);
    onProgress?.(
      `整门课资料较长，正在分批提炼核心脉络（第 ${i + 1} / ${batches.length} 批）...`,
      pct
    );

    const res = await postChatCompletion(
      config,
      {
        model: config.model,
        temperature: 0.2,
        max_tokens: 2400,
        messages: [
          {
            role: 'system',
            content:
              '你是大学学科资料提炼专家。请把这批课件压缩成高密度的学术知识提要：完整保留所有章节标题、核心概念、公式、定理、对比关系、重要案例和老师反复强调的考点，删除页码/致谢/目录/废话。直接输出清晰的 Markdown 要点。',
          },
          {
            role: 'user',
            content: batches[i].join('\n\n'),
          },
        ],
      },
      signal
    );
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.choices?.[0]?.message?.content) {
      digests.push(`【第 ${i + 1} 批课件提炼】\n${data.choices[0].message.content}`);
    } else {
      digests.push(batches[i].join('\n\n').slice(0, 6000));
    }
  }

  return {
    textContext: digests.join('\n\n'),
    imageUrls,
  };
}

function normalizeRecitationItems(raw: any): RecitationItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item: any, idx: number) => ({
    id: item.id || `rec-${idx + 1}`,
    chapter: item.chapter || '核心模块',
    title: item.title || `背诵条目 ${idx + 1}`,
    tier: ['must_memorize', 'understand_distinguish', 'low_priority'].includes(item.tier)
      ? item.tier
      : 'must_memorize',
    examReason: item.examReason || '结合学科常识与课件篇幅判定为重点内容',
    reciteContent: item.reciteContent || '',
    mnemonic: item.mnemonic || '',
    scoringPoints: Array.isArray(item.scoringPoints) ? item.scoringPoints : [],
    answerTemplate: item.answerTemplate || '',
    knowledgeSupplement: item.knowledgeSupplement || '',
    status: 'unstarted',
  }));
}

export async function generateRecitationCoursePack(params: {
  config: LLMConfig;
  files: UploadedFile[];
  studyMode: StudyMode;
  customInstructions: string;
  onProgress?: (stageText: string, percent: number) => void;
  signal?: AbortSignal;
}): Promise<StudyMaterials> {
  const { config, files, studyMode, customInstructions, onProgress, signal } = params;

  const enabledFiles = files.filter((f) => f.enabled && f.status === 'ready');
  if (enabledFiles.length === 0) {
    throw new Error('请先上传并勾选至少一份有效的课件或讲义资料。');
  }
  assertApiConfigured(config);

  const { textContext, imageUrls } = await prepareFullCourseContext({
    config,
    files: enabledFiles,
    onProgress,
    signal,
  });

  const modeGuide = STUDY_MODE_META[studyMode].promptGuide;
  const customBlock = customInstructions.trim()
    ? `\n用户特别要求：${customInstructions.trim()}`
    : '';

  onProgress?.('正在结合学科常识与知识库研判整门课重点，生成「背诵冲刺手册」与「知识点整理」...', 60);

  const systemPrompt = `你是一位深谙大学命题规律、擅长把一整门课浓缩成高分背诵资料的金牌学长兼学科专家。
核心原则（非常重要，严禁死板罗列 PPT）：
1. 自己思考判断重点：绝对不要把每一页 PPT 平均用力地抄一遍！请结合你自己的学科知识库与大学考试常识，对整门课做全局考情研判：
   - must_memorize（必背压轴）：期末简答、论述、计算、名词解释必考，必须背熟踩分点；
   - understand_distinguish（理解辨析）：选择、判断高频，不需要死记硬背长段落，抓住“核心区别+反例”即可；
   - low_priority（低频略看）：发展史、纯背景介绍、边缘概念，一句话带过帮学生省时间。
2. 主动用知识库补全课件漏洞：老师 PPT 往往只有残缺的关键词或跳步结论。请用你自己的学科常识把因果逻辑、完整定义和考场得分点补齐，并在 knowledgeSupplement 字段自然说明补全了什么。
3. 写给人背的活资料：
   - 在 reciteContent 中，必须把最核心的考场踩分关键词用双花括号 {{关键词}} 包起来（每条 2-5 个挖空点），方便前端一键开启「挖空遮挡背诵」；
   - 对难记的多条性质、排序、分类，务必原创朗朗上口的记忆口诀或生活类比钩子（mnemonic）；
   - 语言精炼好背、有逻辑感，绝不说套话废话。
风格要求：${modeGuide}${customBlock}
重要约束：必须只输出合法的纯 JSON 对象，不要包含任何额外的解释文字。`;

  const userPrompt = `以下是学生上传的一整门课的课件与讲义资料：
${textContext}

请严格按照以下 JSON Schema，一步到位输出「整门课考情研判 + 总复习提纲 + 知识点整理 + 考前背诵冲刺手册」：
{
  "courseOverview": "2-3句话概括这门课的整体知识骨架与内在逻辑",
  "examStrategySummary": "结合你的学科常识，用3-4句大白话点破这门课期末到底怎么考、哪些章节最拉分、哪些内容可以战略性放弃（真正帮学生做减法）",
  "coreThemes": ["核心主线1", "核心主线2", "核心主线3"],
  "studyAdvice": "考前高效背诵与刷题的节奏建议（2-3句话）",
  "totalEstimatedHours": 4,
  "outline": [
    {
      "id": "ch-1",
      "title": "第1章/模块标题",
      "priority": "critical | important | familiar",
      "estimatedMinutes": 35,
      "summary": "本章一句话定位",
      "subtopics": [
        {
          "title": "子主题",
          "keyPoint": "核心结论",
          "examTip": "考法预判"
        }
      ]
    }
  ],
  "recitationItems": [
    {
      "id": "rec-1",
      "chapter": "所属章节",
      "title": "考点标题（直白好记，如：模块耦合度的6个等级排序）",
      "tier": "must_memorize | understand_distinguish | low_priority",
      "examReason": "为什么这样定级（结合大学考试常识与课件权重，1句话说明常考题型）",
      "reciteContent": "最适合直接张嘴背诵的精炼版本，核心关键词必须用 {{关键词}} 标记，例如：软件设计追求 {{高内聚、低耦合}}，耦合从低到高依次为 {{数据耦合}} < {{标记耦合}} < {{控制耦合}} < 外部耦合 < {{公共耦合}} < {{内容耦合}}。",
      "mnemonic": "记忆口诀或生动类比钩子（如：口诀「数标控，外公内」，没有则留空）",
      "scoringPoints": ["考场必须写出的踩分点1", "踩分点2", "踩分点3"],
      "answerTemplate": "遇到简答/分析题时的直接套用答题骨架（可选）",
      "knowledgeSupplement": "课件里没写透、由大模型知识库主动补全的底层理解或易混辨析（可选）"
    }
  ],
  "knowledgePoints": [
    {
      "id": "kp-1",
      "chapter": "所属章节",
      "title": "知识点标题",
      "importance": "high | medium | low",
      "summary": "一句话核心结论",
      "details": "融合课件与学科常识的透彻解释",
      "formulaOrExample": "关键公式、代码或例子（可选）",
      "commonPitfalls": "易错坑点",
      "tags": ["标签1", "标签2"]
    }
  ]
}
要求：recitationItems 生成 8-14 条覆盖整门课的高价值背诵条目（其中 must_memorize 占主力，搭配 understand_distinguish 和 1-2 条 low_priority 帮学生明确什么不用死背）；outline 覆盖整门课主干；knowledgePoints 生成 6-10 条。`;

  const data = await callJsonStage(config, systemPrompt, userPrompt, imageUrls, signal);
  onProgress?.('整门课重点研判与背诵手册生成完成！', 100);

  return {
    teacherOpening:
      '本空间以「整门课直出整理与背诵冲刺」模式生成。你可以先在「背诵冲刺手册」里开启挖空模式高效背诵，也可以随时切到「总复习提纲」或「AI 私教对话」针对不懂的点单独追问。',
    courseOverview: data.courseOverview || '已完成整门课重点研判与背诵资料整理。',
    examStrategySummary:
      data.examStrategySummary ||
      '已结合学科命题常识与课件权重完成分级：建议优先攻克「必背核心」中的挖空踩分点，「理解辨析」看懂区别与反例即可，不必逐字死记。',
    coreThemes: Array.isArray(data.coreThemes) ? data.coreThemes : [],
    studyAdvice:
      data.studyAdvice ||
      '建议先用「挖空背诵模式」过一遍必背核心，再把没背熟的条目筛出来集中二刷。',
    totalEstimatedHours: Number(data.totalEstimatedHours) || 4,
    outline: Array.isArray(data.outline)
      ? data.outline.map((node: any, idx: number) => ({
          id: node.id || `ch-${idx + 1}`,
          title: node.title || `章节 ${idx + 1}`,
          priority: ['critical', 'important', 'familiar'].includes(node.priority)
            ? node.priority
            : 'important',
          estimatedMinutes: Number(node.estimatedMinutes) || 30,
          summary: node.summary || '',
          subtopics: Array.isArray(node.subtopics) ? node.subtopics : [],
        }))
      : [],
    lessonSegments: [],
    revealedSegmentCount: 1,
    knowledgePoints: Array.isArray(data.knowledgePoints)
      ? data.knowledgePoints.map((kp: any, idx: number) => ({
          id: kp.id || `kp-${idx + 1}`,
          chapter: kp.chapter || '综合',
          title: kp.title || `知识点 ${idx + 1}`,
          importance: ['high', 'medium', 'low'].includes(kp.importance) ? kp.importance : 'medium',
          summary: kp.summary || '',
          details: kp.details || '',
          formulaOrExample: kp.formulaOrExample || '',
          commonPitfalls: kp.commonPitfalls || '',
          tags: Array.isArray(kp.tags) ? kp.tags : [],
          mastery: 'unstarted',
        }))
      : [],
    recitationItems: normalizeRecitationItems(data.recitationItems),
    hasRecitationPack: true,
    flashcards: [],
    quiz: [],
    cheatSheet: { terms: [], comparisons: [] },
    hasPracticePack: false,
    generatedAt: Date.now(),
    modelUsed: config.model,
  };
}

export async function generateRecitationOnDemand(params: {
  config: LLMConfig;
  files: UploadedFile[];
  studyMode: StudyMode;
  customInstructions: string;
  signal?: AbortSignal;
}): Promise<{ examStrategySummary: string; recitationItems: RecitationItem[] }> {
  assertApiConfigured(params.config);
  const enabledFiles = params.files.filter((f) => f.enabled && f.status === 'ready');
  const { textContext, imageUrls } = await prepareFullCourseContext({
    config: params.config,
    files: enabledFiles,
    signal: params.signal,
  });
  const modeGuide = STUDY_MODE_META[params.studyMode].promptGuide;
  const customBlock = params.customInstructions.trim()
    ? `\n用户特别要求：${params.customInstructions.trim()}`
    : '';

  const systemPrompt = `你是一位擅长考前押题与高效背诵设计的金牌学长。请结合上传课件与你自己的学科常识，独立研判重点，生成带 {{关键词}} 挖空、记忆口诀和考场踩分点的背诵冲刺手册。不要死板照抄课件！
风格要求：${modeGuide}${customBlock}
重要约束：必须只输出合法的纯 JSON 对象，不要包含额外文字。`;

  const userPrompt = `课件内容如下：
${textContext}

请输出 JSON：
{
  "examStrategySummary": "3-4句考情研判与减负建议：哪些必背、哪些理解即可、哪些可略过",
  "recitationItems": [
    {
      "id": "rec-1",
      "chapter": "所属章节",
      "title": "考点标题",
      "tier": "must_memorize | understand_distinguish | low_priority",
      "examReason": "考法与定级依据",
      "reciteContent": "带 {{关键词}} 挖空标记的精炼背诵正文",
      "mnemonic": "记忆口诀或类比钩子（可选）",
      "scoringPoints": ["踩分点1", "踩分点2"],
      "answerTemplate": "答题框架（可选）",
      "knowledgeSupplement": "大模型知识库补全的课件外背景或易混点（可选）"
    }
  ]
}
要求生成 8-12 条高价值背诵条目。`;

  const data = await callJsonStage(params.config, systemPrompt, userPrompt, imageUrls, params.signal);
  return {
    examStrategySummary: data.examStrategySummary || '',
    recitationItems: normalizeRecitationItems(data.recitationItems),
  };
}

function buildHeatmapPrioritizedCoursewareContext(
  coursewareFiles: UploadedFile[],
  pastExamFiles: UploadedFile[],
  config: LLMConfig,
  maxChars = 22000
): { textContext: string; imageUrls: string[] } {
  const validCourse = coursewareFiles.filter((f) => f.enabled && f.status === 'ready');
  const totalTextChars = validCourse.reduce(
    (sum, f) => sum + (f.kind === 'image' || f.isScannedPdf ? 0 : f.extractedText.length),
    0
  );
  if (totalTextChars <= maxChars) {
    return buildSourceContentBlocks(validCourse, config, maxChars);
  }

  const allowVision = isVisionModelSupported(config);
  const imageUrls: string[] = [];
  const textParts: string[] = [];
  const heatmap = computeExamCoursewareHeatmap(validCourse, pastExamFiles);
  const fileMap = new Map(validCourse.map((f) => [f.id, f]));

  let remaining = maxChars;
  for (const item of heatmap) {
    const f = fileMap.get(item.fileId);
    if (!f) continue;
    if (f.kind === 'image' && f.imageDataUrl) {
      if (allowVision) imageUrls.push(f.imageDataUrl);
      textParts.push(`【图片课件：${f.name}】`);
      continue;
    }
    if (f.isScannedPdf && f.pageImages?.length) {
      if (allowVision) imageUrls.push(...f.pageImages);
      textParts.push(`【扫描版 PDF：《${f.name}》】`);
      continue;
    }
    if (remaining <= 0) break;

    const pages = splitFileIntoPages(f);
    const hotPageNums = new Set(item.topPages.map((p) => p.pageNumber));
    const prioritizedPages = [
      ...pages.filter((p) => hotPageNums.has(p.pageNumber)),
      ...pages.filter((p) => !hotPageNums.has(p.pageNumber)),
    ];
    const perFileLimit = item.tier === 'hot' ? 5000 : item.tier === 'warm' ? 3000 : 1500;
    const budget = Math.min(remaining, perFileLimit);
    let fileText = '';
    for (const p of prioritizedPages) {
      const piece = `[${p.label}] ${p.text}\n`;
      if (fileText.length + piece.length > budget) {
        if (!fileText) fileText = piece.slice(0, budget);
        break;
      }
      fileText += piece;
    }
    remaining -= fileText.length;
    textParts.push(
      `=== 课件：《${f.name}》（热度 ${item.heatScore}/100${item.topKeywords.length ? ` · 命中词：${item.topKeywords.join('、')}` : ''}） ===\n${fileText.trim()}`
    );
  }

  return { textContext: textParts.join('\n\n'), imageUrls };
}

export async function generateExamPrediction(params: {
  config: LLMConfig;
  coursewareFiles: UploadedFile[];
  pastExamFiles: UploadedFile[];
  customInstructions?: string;
  signal?: AbortSignal;
}): Promise<ExamPredictionReport> {
  const { config, coursewareFiles, pastExamFiles, customInstructions = '', signal } = params;
  assertApiConfigured(config);
  if (pastExamFiles.length === 0) {
    throw new Error('请先上传至少一份往年真题或期中/期末试卷。');
  }

  const courseCtx = buildHeatmapPrioritizedCoursewareContext(coursewareFiles, pastExamFiles, config, 22000);
  const examCtx = buildSourceContentBlocks(pastExamFiles, config, 22000);
  const allImages = [...examCtx.imageUrls, ...courseCtx.imageUrls].slice(0, 6);

  const systemPrompt = `你是拥有十年大学期末命题研究经验的金牌教研组长。请将「往年真题/试卷」与「本学期课件」进行深度交叉比对，找出真正年年考的硬核规律，绝不说空话。
重要约束：必须只输出合法的纯 JSON 对象，不要包含额外文字。`;

  const userPrompt = `【往年真题 / 期中期末试卷内容】：
${examCtx.textContext}

【本学期课件 / 讲义内容】：
${courseCtx.textContext || '（暂未上传本学期课件，请结合往年试卷与学科常识分析）'}
${customInstructions ? `\n用户补充：${customInstructions}` : ''}

请严格按以下 JSON Schema 输出「真题 × 课件交叉押题报告」：
{
  "summary": "3-4句高含金量总结：往年卷子最爱考哪几块、哪些题换汤不换药、今年最稳的拿分抓手在哪里",
  "paperStructure": "概括试卷常见题型分布与分值规律（如：选择/填空侧重概念辨析，大题集中在计算/画图/分析）",
  "hotspots": [
    {
      "id": "hot-1",
      "topic": "高频复现考点名称",
      "chapter": "对应课件章节",
      "frequencyLabel": "如：连年必考 / 高频大题 / 选择常客",
      "questionTypes": ["选择题", "计算大题"],
      "examPattern": "剖析老师出题的套路：往年怎么考、常怎么换马甲或挖坑",
      "coursewareMatch": "对照本学期课件：该考点在课件里对应的位置或重点内容",
      "predictedQuestion": "基于往年规律与本学期课件，拟定一道高命中率的今年模拟押题",
      "referenceOutline": "这道押题的核心解题步骤与必须写出的踩分点"
    }
  ]
}
要求 hotspots 输出 5-8 个最具价值的交叉高频考点，按命中率从高到低排序。`;

  const data = await callJsonStage(config, systemPrompt, userPrompt, allImages, signal);
  return {
    summary: data.summary || '已完成往年真题与本学期课件交叉比对。',
    paperStructure: data.paperStructure || '结合往年试卷整理的题型与分值规律。',
    hotspots: Array.isArray(data.hotspots)
      ? data.hotspots.map((h: any, idx: number) => ({
          id: h.id || `hot-${idx + 1}`,
          topic: h.topic || `高频考点 ${idx + 1}`,
          chapter: h.chapter || '综合',
          frequencyLabel: h.frequencyLabel || '高频考点',
          questionTypes: Array.isArray(h.questionTypes) ? h.questionTypes : ['综合题'],
          examPattern: h.examPattern || '',
          coursewareMatch: h.coursewareMatch || '',
          predictedQuestion: h.predictedQuestion || '',
          referenceOutline: h.referenceOutline || '',
        }))
      : [],
    generatedAt: Date.now(),
  };
}

export async function gradeFeynmanRecall(params: {
  config: LLMConfig;
  topicTitle: string;
  referenceContent: string;
  scoringPoints: string[];
  studentExplanation: string;
  signal?: AbortSignal;
}): Promise<FeynmanResult> {
  const { config, topicTitle, referenceContent, scoringPoints, studentExplanation, signal } = params;
  assertApiConfigured(config);

  const systemPrompt = `你是一位擅长「费曼学习法」的大学课程私教。学生刚刚在不看背诵稿的情况下，用自己的大白话复述了一个考点。
请像阅卷老师 + 真人私教一样精准评估：
1. 肯定学生说对的直觉和命中的考场踩分点；
2. 毫不客气但温和地指出漏掉的必考关键词和概念/逻辑漏洞；
3. 给出一版 2-3 句话的“考场满分精炼表达”。
重要约束：必须只输出合法的纯 JSON 对象，不要包含额外文字。`;

  const userPrompt = `抽查考点：${topicTitle}
标准参考内容：${referenceContent.replace(/\{\{|\}\}/g, '')}
核心踩分点：${scoringPoints.join('；') || '无'}
学生刚才的盲讲复述：${studentExplanation}

请输出 JSON：
{
  "score": 82,
  "hitPoints": ["学生已经答对/命中的要点1", "要点2"],
  "missedPoints": ["学生漏掉、考场会扣分的关键点1", "关键点2"],
  "logicGaps": "指出表达中不够严谨、容易被扣分或概念混淆的地方（若无则写“逻辑清晰，没有明显漏洞”）",
  "polishedVersion": "帮学生把刚才的大白话润色成 2-3 句可直接写在考卷上的高分答案",
  "encouragement": "一句话自然鼓励或下一步建议"
}`;

  const data = await callJsonStage(config, systemPrompt, userPrompt, [], signal);
  const rawScore = Number(data.score);
  return {
    score: Number.isFinite(rawScore) ? Math.max(0, Math.min(100, rawScore)) : 75,
    hitPoints: Array.isArray(data.hitPoints) ? data.hitPoints : [],
    missedPoints: Array.isArray(data.missedPoints) ? data.missedPoints : [],
    logicGaps: data.logicGaps || '整体表达清晰。',
    polishedVersion: data.polishedVersion || '',
    encouragement: data.encouragement || '用自己的话讲出来就是最好的巩固，继续抽查下一题吧！',
  };
}

export async function generateStudyMaterials(params: {
  config: LLMConfig;
  files: UploadedFile[];
  studyMode: StudyMode;
  customInstructions: string;
  includePracticePack?: boolean;
  onProgress?: (stageText: string, percent: number) => void;
  signal?: AbortSignal;
}): Promise<StudyMaterials> {
  const {
    config,
    files,
    studyMode,
    customInstructions,
    includePracticePack = false,
    onProgress,
    signal,
  } = params;

  const enabledFiles = files.filter((f) => f.enabled && f.status === 'ready');
  if (enabledFiles.length === 0) {
    throw new Error('请先上传并勾选至少一份有效的课件或讲义资料。');
  }
  assertApiConfigured(config);

  const { textContext, imageUrls } = await prepareFullCourseContext({
    config,
    files: enabledFiles,
    onProgress,
    signal,
  });
  const modeGuide = STUDY_MODE_META[studyMode].promptGuide;
  const customBlock = customInstructions.trim()
    ? `\n用户特别要求：${customInstructions.trim()}`
    : '';

  onProgress?.('正在通读课件主线，为你编排「分段互动精讲课堂」与「总复习提纲」...', 55);

  const stage1System = `你是一位经验丰富、讲课生动自然、绝不照本宣科的大学私教老师。
教学原则（非常重要）：
1. 课件是主线，不是知识的天花板：遇到课件写得太干瘪、跳步或抽象的地方，主动用生活比喻、真实工程/学科案例或前置知识讲透，并自然标注“课件外补充”。绝不要只把 PPT 原文换个词复述一遍！
2. 拒绝一次性倾倒与八股文：不要用“一、定义 二、特点 三、总结”这种死板教科书模板来写精讲，而是像面对面聊天一样，用短句、因果逻辑和具体例子，一次讲透一个小难点。
3. 跳过版权页、致谢、目录、页码等废话，直击真正有理解门槛的核心内容。
风格要求：${modeGuide}${customBlock}
重要约束：必须只输出合法的纯 JSON 对象，不要包含任何额外的解释文字。`;

  const stage1User = `以下是学生上传的课件与讲义内容：
${textContext}

请严格按照以下 JSON Schema 生成导览课与核心结构（先搭主干、分段精讲，不一口气倒完所有边角料）：
{
  "teacherOpening": "老师第一次开口的欢迎语（50-100字），用自然亲切的口吻告诉学生这套课件的主线是什么，以及我们会一段一段慢慢讲、随时可以打断追问或跳出课件拓展。",
  "courseOverview": "2-3句话概括本套课件的核心脉络与考查逻辑",
  "coreThemes": ["核心主线1", "核心主线2", "核心主线3"],
  "studyAdvice": "针对本套资料的复习顺序与备考建议（2-3句话）",
  "totalEstimatedHours": 3.5,
  "outline": [
    {
      "id": "ch-1",
      "title": "第1章/模块标题",
      "priority": "critical | important | familiar",
      "estimatedMinutes": 35,
      "summary": "本章核心内容一句话概括",
      "subtopics": [
        {
          "title": "子主题名称",
          "keyPoint": "关键结论或核心机制",
          "examTip": "常见考法或复习提示（可选）"
        }
      ]
    }
  ],
  "lessonSegments": [
    {
      "id": "seg-1",
      "chapter": "所属章节标题",
      "title": "本段小标题（直击本段要解决的核心问题，如：为什么不能只看语句覆盖？）",
      "sourceQuote": "课件里真实出现的一句关键原文或公式（简短摘录）",
      "explain": "160-280字，老师当面讲课的口语化精讲：先用大白话说清这句原文到底在解决什么问题、为什么这样设计，再举一个具体好懂的例子或反例，最后点破最容易误解的坑。自然分2-3个短段落，绝不写死板的栏目名。",
      "beyondSlideNote": "课件里没展开但对理解极有帮助的一句拓展背景、前置知识或真实场景类比（可选）",
      "checkQuestion": "讲完这一段后顺口问学生的一个小互动问题，让学生用自己的话想一想（简短具体，不搞题海）"
    }
  ],
  "knowledgePoints": [
    {
      "id": "kp-1",
      "chapter": "所属章节名称",
      "title": "知识点标题",
      "importance": "high | medium | low",
      "summary": "一句话核心结论",
      "details": "清晰完整的原理展开说明",
      "formulaOrExample": "关键公式、伪代码或具体案例（没有则留空字符串）",
      "commonPitfalls": "最容易混淆或丢分的易错点",
      "tags": ["标签1", "标签2"]
    }
  ]
}
要求：outline 覆盖主要章节（3-6 个模块）；lessonSegments 拆成 5-8 个循序渐进的精讲小段（每段聚焦一个核心理解门槛）；knowledgePoints 提取 6-10 个最具价值的知识点。`;

  const stage1Data = await callJsonStage(config, stage1System, stage1User, imageUrls, signal);

  let stage2Data: any = null;
  if (includePracticePack) {
    onProgress?.('正在按需生成「记忆闪卡」「自测习题」与「高频速记表」...', 80);
    stage2Data = await generatePracticePackRaw({
      config,
      textContext,
      imageUrls,
      studyMode,
      customInstructions,
      signal,
    });
  }

  onProgress?.('备课完成，进入互动课堂！', 100);

  return {
    teacherOpening:
      stage1Data.teacherOpening ||
      '我已经把你上传的课件通读了一遍。咱们不一口气把整本讲义倒给你，我把主线拆成了几个循序渐进的小段——咱们一段一段过，哪段没听懂随时点「换个例子细讲」或者直接打断我追问！',
    courseOverview: stage1Data.courseOverview || '已完成课件主线梳理与课堂备课。',
    coreThemes: Array.isArray(stage1Data.coreThemes) ? stage1Data.coreThemes : [],
    studyAdvice:
      stage1Data.studyAdvice ||
      '建议先在「互动精讲课堂」逐段把主线听懂并做完小互动，再按需生成闪卡和自测题查漏补缺。',
    totalEstimatedHours: Number(stage1Data.totalEstimatedHours) || 3,
    outline: Array.isArray(stage1Data.outline)
      ? stage1Data.outline.map((node: any, idx: number) => ({
          id: node.id || `ch-${idx + 1}`,
          title: node.title || `章节 ${idx + 1}`,
          priority: ['critical', 'important', 'familiar'].includes(node.priority)
            ? node.priority
            : 'important',
          estimatedMinutes: Number(node.estimatedMinutes) || 30,
          summary: node.summary || '',
          subtopics: Array.isArray(node.subtopics) ? node.subtopics : [],
        }))
      : [],
    lessonSegments: Array.isArray(stage1Data.lessonSegments)
      ? stage1Data.lessonSegments.map((seg: any, idx: number) => ({
          id: seg.id || `seg-${idx + 1}`,
          chapter: seg.chapter || '核心主线',
          title: seg.title || `第 ${idx + 1} 段精讲`,
          sourceQuote: seg.sourceQuote || '',
          explain: seg.explain || '',
          beyondSlideNote: seg.beyondSlideNote || '',
          checkQuestion: seg.checkQuestion || '',
        }))
      : [],
    revealedSegmentCount: 1,
    recitationItems: [],
    hasRecitationPack: false,
    knowledgePoints: Array.isArray(stage1Data.knowledgePoints)
      ? stage1Data.knowledgePoints.map((kp: any, idx: number) => ({
          id: kp.id || `kp-${idx + 1}`,
          chapter: kp.chapter || '综合',
          title: kp.title || `知识点 ${idx + 1}`,
          importance: ['high', 'medium', 'low'].includes(kp.importance) ? kp.importance : 'medium',
          summary: kp.summary || '',
          details: kp.details || '',
          formulaOrExample: kp.formulaOrExample || '',
          commonPitfalls: kp.commonPitfalls || '',
          tags: Array.isArray(kp.tags) ? kp.tags : [],
          mastery: 'unstarted',
        }))
      : [],
    flashcards: stage2Data ? normalizeFlashcards(stage2Data.flashcards) : [],
    quiz: stage2Data ? normalizeQuiz(stage2Data.quiz) : [],
    cheatSheet: stage2Data
      ? {
          terms: Array.isArray(stage2Data.cheatSheet?.terms) ? stage2Data.cheatSheet.terms : [],
          comparisons: Array.isArray(stage2Data.cheatSheet?.comparisons)
            ? stage2Data.cheatSheet.comparisons
            : [],
        }
      : { terms: [], comparisons: [] },
    hasPracticePack: Boolean(stage2Data),
    generatedAt: Date.now(),
    modelUsed: config.model,
  };
}

function normalizeFlashcards(raw: any): StudyMaterials['flashcards'] {
  if (!Array.isArray(raw)) return [];
  return raw.map((fc: any, idx: number) => ({
    id: fc.id || `fc-${idx + 1}`,
    chapter: fc.chapter || '综合',
    front: fc.front || '',
    back: fc.back || '',
    hint: fc.hint || '',
    status: 'new',
  }));
}

function normalizeQuiz(raw: any): StudyMaterials['quiz'] {
  if (!Array.isArray(raw)) return [];
  return raw.map((q: any, idx: number) => ({
    id: q.id || `q-${idx + 1}`,
    type: q.type === 'short_answer' ? 'short_answer' : 'mcq',
    chapter: q.chapter || '综合',
    difficulty: ['easy', 'medium', 'hard'].includes(q.difficulty) ? q.difficulty : 'medium',
    question: q.question || '',
    options: Array.isArray(q.options) ? q.options : undefined,
    correctAnswer: q.correctAnswer || '',
    explanation: q.explanation || '',
  }));
}

async function generatePracticePackRaw(params: {
  config: LLMConfig;
  textContext: string;
  imageUrls: string[];
  studyMode: StudyMode;
  customInstructions: string;
  signal?: AbortSignal;
}): Promise<any> {
  const { config, textContext, imageUrls, studyMode, customInstructions, signal } = params;
  const modeGuide = STUDY_MODE_META[studyMode].promptGuide;
  const customBlock = customInstructions.trim()
    ? `\n用户特别要求：${customInstructions.trim()}`
    : '';

  const stage2System = `你是一位擅长命题与高效记忆设计的大学课程私教。请根据课件内容，生成高质量的记忆闪卡、自测习题和考前速记表。解析要说人话、讲透为什么，不要死板照抄定义。
风格要求：${modeGuide}${customBlock}
重要约束：必须只输出合法的纯 JSON 对象，不要包含任何额外文字。`;

  const stage2User = `以下是学生上传的课件与讲义内容：
${textContext}

请严格按照以下 JSON Schema 生成巩固复习资料（记忆闪卡、自测习题、高频速记表）：
{
  "flashcards": [
    {
      "id": "fc-1",
      "chapter": "所属章节",
      "front": "正面问题/概念提问（简明扼要）",
      "back": "背面标准答案/核心要点",
      "hint": "记忆口诀或提示（可选）"
    }
  ],
  "quiz": [
    {
      "id": "q-1",
      "type": "mcq",
      "chapter": "所属章节",
      "difficulty": "easy | medium | hard",
      "question": "选择题题干",
      "options": ["A. 选项一", "B. 选项二", "C. 选项三", "D. 选项四"],
      "correctAnswer": "A",
      "explanation": "自然直白的解析，说明为什么选该项以及其他干扰项为何错误"
    },
    {
      "id": "q-2",
      "type": "short_answer",
      "chapter": "所属章节",
      "difficulty": "medium | hard",
      "question": "简答题或场景分析题题干",
      "correctAnswer": "分点列出的参考标准答案",
      "explanation": "踩分点与答题思路解析"
    }
  ],
  "cheatSheet": {
    "terms": [
      {
        "term": "核心术语/公式名称",
        "category": "分类/章节",
        "definition": "精准简短释义",
        "formulaOrNote": "公式或速记要点"
      }
    ],
    "comparisons": [
      {
        "title": "易混淆概念对比标题（如：A vs B）",
        "colA": "概念A",
        "colB": "概念B",
        "rows": [
          { "aspect": "对比维度", "itemA": "A的表现", "itemB": "B的表现" }
        ]
      }
    ]
  }
}
要求：flashcards 生成 8-10 张；quiz 生成 5-7 题（包含 4-5 道单选题 mcq 和 1-2 道简答题 short_answer）；cheatSheet.terms 生成 6-10 条高频术语/公式，comparisons 生成 2 个易混淆概念对比表。`;

  return callJsonStage(config, stage2System, stage2User, imageUrls, signal);
}

export async function generatePracticePackOnDemand(params: {
  config: LLMConfig;
  files: UploadedFile[];
  studyMode: StudyMode;
  customInstructions: string;
  signal?: AbortSignal;
}): Promise<{
  flashcards: StudyMaterials['flashcards'];
  quiz: StudyMaterials['quiz'];
  cheatSheet: StudyMaterials['cheatSheet'];
}> {
  assertApiConfigured(params.config);
  const enabledFiles = params.files.filter((f) => f.enabled && f.status === 'ready');
  const { textContext, imageUrls } = await prepareFullCourseContext({
    config: params.config,
    files: enabledFiles,
    signal: params.signal,
  });
  const raw = await generatePracticePackRaw({
    config: params.config,
    textContext,
    imageUrls,
    studyMode: params.studyMode,
    customInstructions: params.customInstructions,
    signal: params.signal,
  });

  return {
    flashcards: normalizeFlashcards(raw.flashcards),
    quiz: normalizeQuiz(raw.quiz),
    cheatSheet: {
      terms: Array.isArray(raw.cheatSheet?.terms) ? raw.cheatSheet.terms : [],
      comparisons: Array.isArray(raw.cheatSheet?.comparisons) ? raw.cheatSheet.comparisons : [],
    },
  };
}

export async function evaluateSegmentCheck(params: {
  config: LLMConfig;
  segment: LessonSegment;
  userAnswer: string;
  signal?: AbortSignal;
}): Promise<string> {
  const { config, segment, userAnswer, signal } = params;
  assertApiConfigured(config, '请先在右上角「API 设置」中配置 API Key，才能让老师实时点评你的回答。');

  const res = await postChatCompletion(
    config,
    {
      model: config.model,
      temperature: 0.4,
      max_tokens: 450,
      messages: [
        {
          role: 'system',
          content:
            '你是一位温和、敏锐、说话接地气的大学私教老师。学生刚刚回答了你课堂上的“停一下”小提问。请用 2-4 句自然口语直接点评：先肯定答对的直觉或关键词，再直击偏差或补全遗漏的关键逻辑，必要时给一个小类比。不要打分，不要套死板模板，不要超过 160 字。',
        },
        {
          role: 'user',
          content: `本段主题：${segment.title}\n课件原句：${segment.sourceQuote}\n刚才的讲解：${segment.explain}\n你的提问：${segment.checkQuestion}\n学生的回答：${userAnswer}`,
        },
      ],
    },
    signal
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(sanitizeSecretError(data?.error?.message || data?.error || `HTTP ${res.status}`));
  }
  return data?.choices?.[0]?.message?.content?.trim() || '答得很有想法！可以继续看下一段。';
}

export async function streamSegmentAction(params: {
  config: LLMConfig;
  segment: LessonSegment;
  action: 'detail' | 'expand' | 'sprint';
  onChunk: (fullText: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const { config, segment, action, onChunk, signal } = params;
  assertApiConfigured(config, '请先在右上角「API 设置」中配置 API Key。');

  const actionGuide =
    action === 'detail'
      ? '学生说“这段没太听懂，换个例子细讲”。请先一句话点出这段最容易卡壳的地方，然后完全跳出课件原话，用一个生活里或真实工程里具体可感的小例子/反例把它彻底讲明白（220-360字），自然分段，不要用死板小标题。'
      : action === 'expand'
      ? '学生要求“跳出课件，拓展讲讲”。请补充课件里没展开的前置背景、实际工程/学术里怎么用、以及边界条件或常见误区（220-360字），自然说明哪些是课件外补充，绝不要说“课件里没写”。'
      : '学生说“太慢了，给我速通版”。请直接压缩成：1句大白话核心结论 + 1个一秒记住的例子/口诀 + 1句考试最容易考的坑（总共不超过 130 字）。';

  const res = await postChatCompletion(
    config,
    {
      model: config.model,
      temperature: 0.45,
      max_tokens: 900,
      stream: true,
      messages: [
        {
          role: 'system',
          content:
            '你是一位当面讲课的大学私教老师。课件只是主线，不是天花板。像真人聊天一样短句、具体、有停顿，绝不使用“定义：/例子：/总结：”这类八股栏目名。',
        },
        {
          role: 'user',
          content: `当前讲解段落：《${segment.chapter} · ${segment.title}》\n课件原句：${segment.sourceQuote}\n刚才的讲稿：${segment.explain}\n\n要求：${actionGuide}`,
        },
      ],
    },
    signal
  );

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(sanitizeSecretError(errData?.error?.message || errData?.error || `HTTP ${res.status}`));
  }

  return consumeSseStream(res, onChunk, signal);
}

async function consumeSseStream(
  res: Response,
  onChunk: (fullText: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const contentType = res.headers.get('content-type') || '';
  if (!res.body || contentType.includes('application/json')) {
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || '';
    onChunk(text);
    return text;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let accumulated = '';

  const processLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed || !trimmed.startsWith('data:')) return;
    const dataStr = trimmed.slice(5).trim();
    if (dataStr === '[DONE]') return;
    try {
      const parsed = JSON.parse(dataStr);
      const delta = parsed?.choices?.[0]?.delta?.content;
      if (delta) {
        accumulated += delta;
        onChunk(accumulated);
      }
    } catch {
      // Ignore incomplete chunk
    }
  };

  try {
    while (true) {
      if (signal?.aborted) {
        await reader.cancel().catch(() => {});
        throw new DOMException('已停止生成', 'AbortError');
      }
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        processLine(line);
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const line of buffer.split('\n')) {
        processLine(line);
      }
    }
  } catch (err) {
    if (signal?.aborted || isAbortError(err)) {
      throw new DOMException('已停止生成', 'AbortError');
    }
    throw err;
  }

  return accumulated;
}

export async function streamSlideDeepDive(params: {
  config: LLMConfig;
  fileName: string;
  pageLabel: string;
  pageText: string;
  pageImageUrl?: string;
  matchedKeywords: string[];
  mode: 'explain' | 'exam_angle' | 'sprint';
  pastExamSnippet?: string;
  onChunk: (fullText: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const {
    config,
    fileName,
    pageLabel,
    pageText,
    pageImageUrl,
    matchedKeywords,
    mode,
    pastExamSnippet = '',
    onChunk,
    signal,
  } = params;
  assertApiConfigured(config);

  const modePrompt =
    mode === 'explain'
      ? '请把这一页课件彻底讲透：先用大白话说清核心原理与因果逻辑，再给一个具体例子（如数据库 SQL / 计算推导 / 代码案例），涉及数学公式请使用标准 LaTeX（$...$ 或 $$...$$），涉及结构关系（ER 图、B+树、状态机、流程）时可用 ```mermaid 代码块画一张不超过 8 个节点的简洁小图。'
      : mode === 'exam_angle'
      ? '请以大学期末阅卷老师的视角剖析这一页：1) 这一页最常考什么题型（选择/填空/简答/计算）？2) 老师最喜欢在这里怎么挖坑？3) 直接出一道高命中率的模拟题并附带标准踩分点解析。'
      : '请用极简速通版总结这一页：1 句核心结论 + 1 个记住就不忘的口诀/类比 + 1 个最容易丢分的坑（150 字以内）。';

  const userText = `当前正在精读：《${fileName}》 ${pageLabel}
${matchedKeywords.length > 0 ? `真题高频命中词：${matchedKeywords.join('、')}` : ''}

本页课件原文：
${pageText.slice(0, 6000)}
${pastExamSnippet ? `\n相关往年真题节选：\n${pastExamSnippet.slice(0, 2000)}` : ''}

任务要求：${modePrompt}`;

  const useImage = Boolean(pageImageUrl && isVisionModelSupported(config));
  const userMsg = buildUserMessage(userText, useImage && pageImageUrl ? [pageImageUrl] : []);

  const res = await postChatCompletion(
    config,
    {
      model: config.model,
      temperature: 0.4,
      max_tokens: 1800,
      stream: true,
      messages: [
        {
          role: 'system',
          content:
            '你是顶尖大学课程私教。课件是主线不是天花板，大胆用前置知识、工程案例和清晰的 Markdown/LaTeX/Mermaid 讲透当前页，拒绝空洞套话。',
        },
        userMsg,
      ],
    },
    signal
  );

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(sanitizeSecretError(errData?.error?.message || errData?.error || `HTTP ${res.status}`));
  }

  return consumeSseStream(res, onChunk, signal);
}

export async function streamTutorReply(params: {
  config: LLMConfig;
  files: UploadedFile[];
  materials: StudyMaterials | null;
  history: ChatMessage[];
  userQuestion: string;
  teachingMode?: 'direct' | 'guided';
  onChunk: (fullText: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const {
    config,
    files,
    materials,
    history,
    userQuestion,
    teachingMode = 'direct',
    onChunk,
    signal,
  } = params;
  assertApiConfigured(config);

  const coursewareFiles = files.filter((f) => f.enabled && f.status === 'ready');
  const relevantContext = selectRelevantCoursewareContext(userQuestion, coursewareFiles, 24000);
  const { imageUrls } = buildSourceContentBlocks(coursewareFiles, config, 4000);

  const overviewHint = materials
    ? `\n已整理的课程总览：${materials.courseOverview}\n核心章节：${materials.outline.map((o) => o.title).join('、')}`
    : '';

  const modeRule =
    teachingMode === 'guided'
      ? '当前处于【引导思考模式】：先接住学生的问题并给一点关键线索，再顺手提一个具体的小问题引导他自己想通下一步；如果学生说“直接告诉我/别卖关子”，则立刻直接讲透。'
      : '当前处于【直接讲透模式】：先直接回答学生此刻最卡壳的问题，不要先反问；一次讲清一个点，讲完自然收住。';

  const systemPrompt = `你是学生的专属私教老师，不是只会照念 PPT 的复读机。
核心教学原则：
1. 课件是主线，不是天花板：能对上课件原文就自然带出原意；当学生说“没听懂/拓展讲讲/为什么这样”或课件写得太简略时，大胆跳出课件，补充前置知识、真实工程或生活类比、反例和边界条件，并自然说明一句“课件里没展开，我补一个例子”，绝不用“课件没写”挡回学生！
2. 像老师当面说话：短句、具体、有停顿、有画面感。拒绝死板的“定义：/例子：/反例：/一句话总结：”这类八股栏目名，也不要一次性把整章内容全倒出来——缺什么补什么，两三个自然段讲透一个点就够。
3. 灵活响应节奏指令：学生说“速通”就给结论+1个例子；说“考我”就出1-2道能当场答的互动小问；说“举个例子”就给带具体数字或生活场景的实例。
4. ${modeRule}
${overviewHint}

参考课件内容（按问题相关性检索）：
${relevantContext || '（用户暂未上传课件文字，可结合通用学科知识直接辅导）'}`;

  // Attach image context on early turns when vision is supported
  const userMessage =
    imageUrls.length > 0 && history.length <= 4
      ? buildUserMessage(userQuestion, imageUrls.slice(0, 4))
      : { role: 'user', content: userQuestion };

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-10).map((m) => ({ role: m.role, content: m.content })),
    userMessage,
  ];

  const res = await postChatCompletion(
    config,
    {
      model: config.model,
      temperature: 0.45,
      max_tokens: Math.min(config.maxTokens, 3000),
      stream: true,
      messages,
    },
    signal
  );

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(sanitizeSecretError(errData?.error?.message || errData?.error || `HTTP ${res.status}`));
  }

  return consumeSseStream(res, onChunk, signal);
}
