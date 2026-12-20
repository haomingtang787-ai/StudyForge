import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  Globe,
  HardDrive,
  Info,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type { DesktopAppSettings, LLMConfig, ProviderId } from '../types';
import {
  PROVIDER_PRESETS,
  fetchAvailableModels,
  isElectronRuntime,
  testLLMConnection,
} from '../services/llmService';
import { DEFAULT_DESKTOP_SETTINGS } from '../services/storageService';
import type { DesktopAppInfo, UpdateCheckResult } from '../vite-env';

const MODELS_CACHE_KEY = 'studyforge_fetched_models_v1';

function loadCachedModels(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(MODELS_CACHE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

function saveCachedModels(cache: Record<string, string[]>) {
  try {
    localStorage.setItem(MODELS_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

type SettingsTab = 'api' | 'desktop' | 'storage' | 'about';

interface Props {
  open: boolean;
  config: LLMConfig;
  desktopSettings?: DesktopAppSettings;
  onSave: (next: LLMConfig) => void;
  onSaveDesktopSettings?: (next: DesktopAppSettings) => Promise<void> | void;
  onExportBackup?: () => void;
  onImportBackupClick?: () => void;
  onClose: () => void;
}

export const ApiSettingsModal: React.FC<Props> = ({
  open,
  config,
  desktopSettings = DEFAULT_DESKTOP_SETTINGS,
  onSave,
  onSaveDesktopSettings,
  onExportBackup,
  onImportBackupClick,
  onClose,
}) => {
  const inElectron = isElectronRuntime();
  const [activeTab, setActiveTab] = useState<SettingsTab>('api');
  const [draft, setDraft] = useState<LLMConfig>(config);
  const [desktopDraft, setDesktopDraft] = useState<DesktopAppSettings>(desktopSettings);

  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [modelsCache, setModelsCache] = useState<Record<string, string[]>>(loadCachedModels);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [fetchMsg, setFetchMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [modelSearch, setModelSearch] = useState('');

  // Desktop diagnostics & updates
  const [appInfo, setAppInfo] = useState<DesktopAppInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(config);
      setDesktopDraft(desktopSettings);
      setTestResult(null);
      setFetchMsg(null);
      setModelSearch('');
      setUpdateResult(null);
      if (inElectron && window.studyForgeElectron?.getAppInfo) {
        void window.studyForgeElectron.getAppInfo().then(setAppInfo).catch(() => {});
      }
    }
  }, [open, config, desktopSettings, inElectron]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const normalizedUrlKey = draft.baseUrl.trim().replace(/\/+$/, '');
  const fetchedModels = modelsCache[normalizedUrlKey] || [];

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return fetchedModels;
    return fetchedModels.filter((m) => m.toLowerCase().includes(q));
  }, [fetchedModels, modelSearch]);

  if (!open) return null;

  const activePreset = PROVIDER_PRESETS.find((p) => p.id === draft.providerId) || PROVIDER_PRESETS[0];

  const handleSelectProvider = (id: ProviderId) => {
    const preset = PROVIDER_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setTestResult(null);
    setFetchMsg(null);
    setModelSearch('');
    const cachedForPreset = modelsCache[preset.baseUrl.replace(/\/+$/, '')] || [];
    const preferredModel = cachedForPreset.includes(preset.defaultModel)
      ? preset.defaultModel
      : cachedForPreset[0] || preset.defaultModel;
    setDraft((prev) => ({
      ...prev,
      providerId: id,
      baseUrl: preset.baseUrl,
      model: preferredModel,
      visionEnabled: preset.supportsVision,
    }));
  };

  const handleFetchModels = async () => {
    if (!draft.baseUrl.trim()) {
      setFetchMsg({ ok: false, text: '请先填写 API Base URL。' });
      return;
    }
    if (activePreset.requiresKey && !draft.apiKey.trim()) {
      setFetchMsg({ ok: false, text: '请先填写 API Key，再拉取该接口下的最新可用模型。' });
      return;
    }

    setFetchingModels(true);
    setFetchMsg(null);
    const res = await fetchAvailableModels(draft);
    setFetchingModels(false);

    if (res.ok) {
      const nextCache = { ...modelsCache, [normalizedUrlKey]: res.models };
      setModelsCache(nextCache);
      saveCachedModels(nextCache);
      setFetchMsg({ ok: true, text: res.message });

      if (!draft.model.trim() || !res.models.includes(draft.model.trim())) {
        const preferred =
          res.models.find((m) => m === activePreset.defaultModel) || res.models[0];
        if (preferred) {
          setDraft((prev) => ({ ...prev, model: preferred }));
        }
      }
    } else {
      setFetchMsg({ ok: false, text: res.message });
    }
  };

  const handleTest = async () => {
    if (!draft.model.trim()) {
      setTestResult({ ok: false, message: '请先拉取并选择模型（或手动输入模型名称）后再测试连接。' });
      return;
    }
    // Apply desktop network proxy settings before testing if modified
    if (inElectron && onSaveDesktopSettings) {
      await onSaveDesktopSettings(desktopDraft);
    }
    setTesting(true);
    setTestResult(null);
    const res = await testLLMConnection(draft);
    setTestResult({ ok: res.ok, message: res.message });
    setTesting(false);
  };

  const handleCheckUpdates = async () => {
    if (!window.studyForgeElectron?.checkUpdates) return;
    setCheckingUpdate(true);
    setUpdateResult(null);
    try {
      const res = await window.studyForgeElectron.checkUpdates(
        desktopDraft.updateRepoOrManifestUrl
      );
      setUpdateResult(res);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleSave = async () => {
    if (inElectron && onSaveDesktopSettings) {
      await onSaveDesktopSettings(desktopDraft);
    }
    onSave({
      ...draft,
      model: draft.model.trim() || activePreset.defaultModel,
    });
    onClose();
  };

  const tabs: { id: SettingsTab; label: string; Icon: React.FC<any>; desktopOnly?: boolean }[] = [
    { id: 'api', label: '大模型 API', Icon: KeyRound },
    { id: 'desktop', label: '网络与监听', Icon: Globe, desktopOnly: true },
    { id: 'storage', label: '本地存储与备份', Icon: HardDrive },
    { id: 'about', label: '关于与更新', Icon: Info, desktopOnly: true },
  ];

  const visibleTabs = tabs.filter((t) => !t.desktopOnly || inElectron);

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4">
      <div className="bg-white border border-stone-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 bg-stone-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <KeyRound className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-stone-900">
                {inElectron ? '应用设置中心（桌面版）' : '大模型 API 与工作区设置'}
              </h2>
              <p className="text-xs text-stone-500">
                {inElectron
                  ? '本地加密存储密钥 · 实时文件夹监听 · 系统代理与版本检查'
                  : '自带 API 密钥，数据仅保存于本地浏览器'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition cursor-pointer"
            aria-label="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Settings Sub-Tabs */}
        <div className="px-6 py-2 border-b border-stone-200 bg-stone-50/40 flex flex-wrap gap-1.5">
          {visibleTabs.map((tab) => {
            const Icon = tab.Icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-stone-600 hover:bg-stone-200/60 hover:text-stone-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {activeTab === 'api' && (
            <>
              {/* Step 1: Provider Grid */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2.5">
                  第一步 · 选择模型服务商预设
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PROVIDER_PRESETS.map((preset) => {
                    const selected = draft.providerId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectProvider(preset.id)}
                        className={`text-left px-3 py-2.5 rounded-xl border transition cursor-pointer ${
                          selected
                            ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/15'
                            : 'border-stone-200 hover:border-stone-300 bg-white'
                        }`}
                      >
                        <div className="text-xs font-semibold text-stone-900 truncate">{preset.name}</div>
                        <div className="text-[11px] text-stone-500 mt-0.5 truncate">{preset.badge}</div>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    {activePreset.docHint}
                  </span>
                  {activePreset.apiKeyUrl && (
                    <a
                      href={activePreset.apiKeyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-medium transition shrink-0"
                    >
                      {activePreset.apiKeyLinkLabel || `前往 ${activePreset.name} 获取 API Key`}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {/* Step 2: Base URL & API Key */}
              <div className="space-y-3.5 pt-2 border-t border-stone-100">
                <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  第二步 · 填写接口地址与密钥
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">API Base URL</label>
                  <input
                    type="url"
                    value={draft.baseUrl}
                    onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                    placeholder="https://api.openai.com/v1"
                    className="w-full px-3.5 py-2 text-sm font-mono bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-stone-700">
                      API Key {!activePreset.requiresKey && <span className="text-stone-400">(本地服务可留空)</span>}
                    </label>
                    <div className="flex items-center gap-3">
                      {activePreset.apiKeyUrl && activePreset.requiresKey && (
                        <a
                          href={activePreset.apiKeyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 hover:underline font-medium"
                        >
                          获取 {activePreset.name} Key
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {draft.apiKey && (
                        <button
                          type="button"
                          onClick={() => setDraft({ ...draft, apiKey: '' })}
                          className="text-xs text-rose-600 hover:underline cursor-pointer"
                        >
                          清空密钥
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={draft.apiKey}
                      onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                      placeholder={activePreset.requiresKey ? 'sk-...' : '无需填写'}
                      className="w-full pl-3.5 pr-10 py-2 text-sm font-mono bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                      title={showKey ? '隐藏密钥' : '显示密钥'}
                    >
                      {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Step 3: Live Model Fetch & Selection */}
              <div className="space-y-3 pt-2 border-t border-stone-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    第三步 · 拉取并选择模型
                  </div>
                  <button
                    type="button"
                    onClick={handleFetchModels}
                    disabled={fetchingModels}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
                  >
                    {fetchingModels ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    {fetchedModels.length > 0 ? '刷新模型列表' : '拉取可用模型列表'}
                  </button>
                </div>

                {fetchMsg && (
                  <div
                    className={`flex items-start gap-2 px-3 py-2 rounded-xl text-xs border ${
                      fetchMsg.ok
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-900 border-amber-200'
                    }`}
                  >
                    {fetchMsg.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <span>{fetchMsg.text}</span>
                  </div>
                )}

                {fetchedModels.length > 0 ? (
                  <div className="border border-stone-200 rounded-xl overflow-hidden bg-stone-50/50">
                    <div className="px-3 py-2 border-b border-stone-200 bg-white flex items-center justify-between gap-2">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={modelSearch}
                          onChange={(e) => setModelSearch(e.target.value)}
                          placeholder={`在已拉取的 ${fetchedModels.length} 个模型中搜索...`}
                          className="w-full pl-8 pr-2 py-1 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:border-indigo-500 focus:bg-white"
                        />
                      </div>
                      <span className="text-[11px] text-stone-400 shrink-0 font-mono">
                        {filteredModels.length} / {fetchedModels.length}
                      </span>
                    </div>

                    <div className="max-h-40 overflow-y-auto p-1.5 space-y-0.5">
                      {filteredModels.length === 0 ? (
                        <div className="py-4 text-center text-xs text-stone-400">
                          未找到匹配的模型，可直接在下框手动输入
                        </div>
                      ) : (
                        filteredModels.map((m) => {
                          const active = draft.model === m;
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setDraft({ ...draft, model: m })}
                              className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-mono flex items-center justify-between gap-2 transition cursor-pointer ${
                                active
                                  ? 'bg-indigo-600 text-white font-semibold'
                                  : 'text-stone-700 hover:bg-stone-200/60'
                              }`}
                            >
                              <span className="truncate">{m}</span>
                              {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-stone-50 border border-dashed border-stone-300 text-xs text-stone-500 leading-relaxed">
                    填写上方的 <strong>API Base URL</strong> 与 <strong>API Key</strong> 后，点击右上角「<strong>拉取可用模型列表</strong>」，即可自动获取该服务商当前最新的全部可用型号。
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    当前选中模型 ID（支持手动输入/微调）
                  </label>
                  <input
                    type="text"
                    value={draft.model}
                    onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                    placeholder={`请先拉取模型列表，或手动输入（如 ${activePreset.defaultModel}）`}
                    className="w-full px-3.5 py-2 text-sm font-mono bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition"
                  />
                </div>
              </div>

              {/* Advanced Parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-100">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-stone-700">创造性 (Temperature)</span>
                    <span className="font-mono text-stone-500">{draft.temperature}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.1}
                    value={draft.temperature}
                    onChange={(e) => setDraft({ ...draft, temperature: parseFloat(e.target.value) })}
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-stone-700">单次最大输出 (Max Tokens)</span>
                    <span className="font-mono text-stone-500">{draft.maxTokens}</span>
                  </div>
                  <input
                    type="range"
                    min={2048}
                    max={16384}
                    step={1024}
                    value={draft.maxTokens}
                    onChange={(e) => setDraft({ ...draft, maxTokens: parseInt(e.target.value, 10) })}
                    className="w-full accent-indigo-600"
                  />
                </div>
              </div>

              {/* Security & Multimodal */}
              <div className="space-y-2.5 pt-2 border-t border-stone-100">
                <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/80 space-y-2">
                  <div className="text-xs font-semibold text-emerald-950 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    API 密钥存储策略
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {inElectron && (
                      <button
                        type="button"
                        onClick={() => setDraft({ ...draft, keyStorage: 'safeStorage' })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                          draft.keyStorage === 'safeStorage'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-stone-700 border-stone-200 hover:border-emerald-300'
                        }`}
                      >
                        系统加密钥匙串存储（重启免填 · 最推荐）
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, keyStorage: 'session' })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                        draft.keyStorage === 'session'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-stone-700 border-stone-200 hover:border-emerald-300'
                      }`}
                    >
                      仅本次运行有效（关闭应用自动清除）
                    </button>
                    {!inElectron && (
                      <button
                        type="button"
                        onClick={() => setDraft({ ...draft, keyStorage: 'local' })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                          draft.keyStorage === 'local'
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-stone-700 border-stone-200 hover:border-indigo-300'
                        }`}
                      >
                        存本机浏览器（下次免重填）
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-emerald-900/80 leading-relaxed">
                    {inElectron
                      ? '选择系统加密存储时，Electron 会调用 Windows DPAPI / macOS Keychain 加密密钥后落盘，绝不留明文。'
                      : '密钥绝不写入导出文件，报错信息也会自动脱敏隐藏密钥。'}
                  </p>
                </div>

                {!inElectron && (
                  <label className="flex items-start gap-3 p-3 rounded-xl bg-stone-50 border border-stone-200/80 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.useLocalProxy}
                      onChange={(e) => setDraft({ ...draft, useLocalProxy: e.target.checked })}
                      className="mt-0.5 rounded accent-indigo-600"
                    />
                    <div className="text-xs">
                      <div className="font-semibold text-stone-800 flex items-center gap-1.5">
                        <Server className="w-3.5 h-3.5 text-indigo-600" />
                        启用内置本地代理防跨域（推荐）
                      </div>
                      <p className="text-stone-500 mt-0.5">
                        通过本地服务转发请求，彻底解决浏览器调用第三方 API 时的 CORS 报错。
                      </p>
                    </div>
                  </label>
                )}

                <label className="flex items-start gap-3 p-3 rounded-xl bg-stone-50 border border-stone-200/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.visionEnabled}
                    onChange={(e) => setDraft({ ...draft, visionEnabled: e.target.checked })}
                    className="mt-0.5 rounded accent-indigo-600"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-stone-800">向模型发送图片课件（多模态视觉）</div>
                    <p className="text-stone-500 mt-0.5">
                      若您上传了扫描 PDF 或板书拍照图片，且所选模型支持视觉识图，开启后将直接发送图像解析。
                    </p>
                  </div>
                </label>
              </div>

              {testResult && (
                <div
                  className={`flex items-start gap-2.5 p-3.5 rounded-xl text-xs border ${
                    testResult.ok
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span className="break-all">{testResult.message}</span>
                </div>
              )}
            </>
          )}

          {activeTab === 'desktop' && inElectron && (
            <div className="space-y-5">
              {/* Proxy */}
              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  网络代理设置（主进程使用系统网络栈 · 天然免跨域）
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'system', title: '跟随系统代理', desc: '自动继承 Clash / v2ray 等系统代理' },
                      { id: 'direct', title: '直连网络', desc: '忽略系统代理直接请求接口' },
                      { id: 'custom', title: '自定义代理', desc: '手动指定 HTTP/SOCKS 代理地址' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDesktopDraft({ ...desktopDraft, proxyMode: opt.id })}
                      className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                        desktopDraft.proxyMode === opt.id
                          ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/15'
                          : 'border-stone-200 hover:border-stone-300 bg-white'
                      }`}
                    >
                      <div className="text-xs font-bold text-stone-900">{opt.title}</div>
                      <div className="text-[11px] text-stone-500 mt-0.5">{opt.desc}</div>
                    </button>
                  ))}
                </div>

                {desktopDraft.proxyMode === 'custom' && (
                  <input
                    type="text"
                    value={desktopDraft.customProxyUrl}
                    onChange={(e) =>
                      setDesktopDraft({ ...desktopDraft, customProxyUrl: e.target.value })
                    }
                    placeholder="例如：http://127.0.0.1:7890"
                    className="w-full px-3.5 py-2 text-xs font-mono bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:border-indigo-500"
                  />
                )}

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-stone-700">大模型请求超时上限</span>
                    <span className="font-mono text-stone-500">{desktopDraft.requestTimeoutSec} 秒</span>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={300}
                    step={15}
                    value={desktopDraft.requestTimeoutSec}
                    onChange={(e) =>
                      setDesktopDraft({
                        ...desktopDraft,
                        requestTimeoutSec: parseInt(e.target.value, 10),
                      })
                    }
                    className="w-full accent-indigo-600"
                  />
                </div>
              </div>

              {/* Folder Watching & Lifecycle */}
              <div className="space-y-2.5 pt-3 border-t border-stone-100">
                <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  本地文件夹实时监听与窗口行为
                </div>

                <label className="flex items-start gap-3 p-3 rounded-xl bg-stone-50 border border-stone-200/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={desktopDraft.autoWatchFolders}
                    onChange={(e) =>
                      setDesktopDraft({ ...desktopDraft, autoWatchFolders: e.target.checked })
                    }
                    className="mt-0.5 rounded accent-indigo-600"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-stone-800">实时监听已挂载课程文件夹（fs.watch）</div>
                    <p className="text-stone-500 mt-0.5">
                      磁盘中新增课件、删除或修改了 PPT/PDF/笔记后，App 内自动刷新目录并标出变动文件。
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-xl bg-stone-50 border border-stone-200/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={desktopDraft.autoSyncUpdatedFiles}
                    onChange={(e) =>
                      setDesktopDraft({ ...desktopDraft, autoSyncUpdatedFiles: e.target.checked })
                    }
                    className="mt-0.5 rounded accent-indigo-600"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-stone-800">磁盘文件修改后自动重新解析同步</div>
                    <p className="text-stone-500 mt-0.5">
                      关闭时会在课件列表提示「磁盘已修改 · 同步更新」由你确认；开启后自动重读最新正文（保留笔记与错题进度）。
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-xl bg-stone-50 border border-stone-200/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={desktopDraft.confirmOnCloseWhileBusy}
                    onChange={(e) =>
                      setDesktopDraft({
                        ...desktopDraft,
                        confirmOnCloseWhileBusy: e.target.checked,
                      })
                    }
                    className="mt-0.5 rounded accent-indigo-600"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-stone-800">AI 生成进行中关闭窗口时弹出提醒</div>
                    <p className="text-stone-500 mt-0.5">
                      避免手滑点到右上角关闭按钮导致长篇课件解析中断。
                    </p>
                  </div>
                </label>
              </div>
            </div>
          )}

          {activeTab === 'storage' && (
            <div className="space-y-4">
              {inElectron && appInfo ? (
                <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-stone-900">本地原生文件持久化（自动双份备份）</span>
                    <span className="font-mono text-indigo-700 font-semibold">
                      数据文件：{formatBytes(appInfo.packsSizeBytes)}
                    </span>
                  </div>
                  <div className="space-y-1 text-[11px] text-stone-600 font-mono break-all">
                    <div>数据目录：{appInfo.dataDir}</div>
                    <div>日志目录：{appInfo.logsDir}</div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void window.studyForgeElectron?.openPath({ kind: 'data' })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 font-medium cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                      打开本地数据目录
                    </button>
                    <button
                      type="button"
                      onClick={() => void window.studyForgeElectron?.openPath({ kind: 'logs' })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 font-medium cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-stone-500" />
                      打开运行日志目录
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-600 leading-relaxed">
                  当前处于浏览器网页环境，课程数据保存于本机浏览器 IndexedDB 中。
                </div>
              )}

              <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-200/80 space-y-3 text-xs">
                <div className="font-bold text-indigo-950">整站课程空间备份与迁移（.json）</div>
                <p className="text-indigo-900/80 leading-relaxed">
                  包含所有课程空间的课件文本、精讲笔记、背诵进度、错题记录与私教对话，可用于跨电脑迁移或长期归档。
                </p>
                <div className="flex flex-wrap gap-2">
                  {onExportBackup && (
                    <button
                      type="button"
                      onClick={onExportBackup}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      导出整站备份 (.json)
                    </button>
                  )}
                  {onImportBackupClick && (
                    <button
                      type="button"
                      onClick={onImportBackupClick}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 font-semibold cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      导入备份文件恢复
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'about' && inElectron && (
            <div className="space-y-4">
              {appInfo && (
                <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-stone-900">{appInfo.appName} 桌面端</span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-mono font-semibold">
                      v{appInfo.appVersion}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono text-stone-600 pt-1">
                    <div>Electron: {appInfo.electronVersion}</div>
                    <div>Chromium: {appInfo.chromeVersion}</div>
                    <div>Node.js: {appInfo.nodeVersion}</div>
                    <div>平台: {appInfo.platform} ({appInfo.arch})</div>
                  </div>
                  <div className="text-[11px] text-stone-500 pt-1">
                    快捷键：<code className="px-1 bg-white border rounded">Ctrl + ,</code> 打开设置 ·{' '}
                    <code className="px-1 bg-white border rounded">F12</code> 开发者工具
                  </div>
                </div>
              )}

              <div className="p-4 rounded-xl bg-white border border-stone-200 space-y-3 text-xs">
                <div className="font-bold text-stone-900">版本检查与更新源</div>
                <input
                  type="text"
                  value={desktopDraft.updateRepoOrManifestUrl}
                  onChange={(e) =>
                    setDesktopDraft({ ...desktopDraft, updateRepoOrManifestUrl: e.target.value })
                  }
                  placeholder="填写 GitHub 仓库（如 owner/studyforge）或版本清单 JSON URL"
                  className="w-full px-3.5 py-2 text-xs font-mono bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:border-indigo-500"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={checkingUpdate}
                    onClick={() => void handleCheckUpdates()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white font-semibold cursor-pointer"
                  >
                    {checkingUpdate ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    立即检查更新
                  </button>
                </div>

                {updateResult && (
                  <div
                    className={`p-3 rounded-xl border space-y-1.5 ${
                      updateResult.ok && !updateResult.hasUpdate
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : updateResult.hasUpdate
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-950'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <div className="font-semibold">{updateResult.message}</div>
                    {updateResult.notes && (
                      <pre className="whitespace-pre-wrap text-[11px] opacity-85 font-sans">
                        {updateResult.notes}
                      </pre>
                    )}
                    {updateResult.hasUpdate && updateResult.downloadUrl && (
                      <a
                        href={updateResult.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 underline"
                      >
                        前往下载最新版本 <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-stone-200 bg-stone-50/70">
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={testing}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 disabled:opacity-50 transition cursor-pointer"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-indigo-600" />}
            测试 API 连通性
          </button>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition cursor-pointer"
            >
              保存设置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
