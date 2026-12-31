import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  PlugZap,
  ShieldCheck,
  Volume2,
  X,
  AlertCircle,
} from 'lucide-react';
import { ApiConfig, ProviderPresetId } from '../types';
import { PROVIDER_PRESETS } from '../data/scenarios';
import { testApiConnection } from '../services/llm';

interface SettingsModalProps {
  config: ApiConfig;
  onSave: (next: ApiConfig) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  config,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<ApiConfig>(config);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const activePreset =
    PROVIDER_PRESETS.find((p) => p.id === draft.preset) ?? PROVIDER_PRESETS[0];

  const handlePresetChange = (presetId: ProviderPresetId) => {
    const preset = PROVIDER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDraft((prev) => ({
      ...prev,
      preset: presetId,
      baseUrl: preset.baseUrl || prev.baseUrl,
      model: preset.defaultModel || prev.model,
    }));
    setTestResult(null);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testApiConnection(draft);
    setTestResult({ ok: res.ok, message: res.message });
    setTesting(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <PlugZap className="w-4 h-4 text-emerald-400" />
              API 与语音配置（自带 Key）
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              默认兼容 DeepSeek 及所有 OpenAI 格式接口
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto text-sm">
          {/* 预设下拉 */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              模型服务商预设
            </label>
            <select
              value={draft.preset}
              onChange={(e) => handlePresetChange(e.target.value as ProviderPresetId)}
              className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-2.5 text-white focus:outline-none focus:border-emerald-400"
            >
              {PROVIDER_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {/* API Key */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-300">
                API Key（留空则使用离线演示模式）
              </label>
              {activePreset.docUrl && (
                <a
                  href={activePreset.docUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-emerald-400 hover:underline"
                >
                  去获取 Key →
                </a>
              )}
            </div>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder={activePreset.keyHint}
                className="w-full rounded-xl bg-slate-800 border border-slate-700 pl-3 pr-10 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Base URL + Model */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Base URL
              </label>
              <input
                type="text"
                value={draft.baseUrl}
                onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                placeholder="https://api.deepseek.com/v1"
                className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                模型名称 (Model)
              </label>
              <input
                type="text"
                value={draft.model}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                placeholder="deepseek-chat"
                className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          {/* 测试连通性 */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-750 border border-slate-700 py-2 text-xs font-semibold text-emerald-300 disabled:opacity-50"
            >
              {testing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  正在测试接口连通性...
                </>
              ) : (
                <>
                  <PlugZap className="w-4 h-4" />
                  测试 API 连通性
                </>
              )}
            </button>

            {testResult && (
              <div
                className={`rounded-xl px-3 py-2 text-xs flex items-start gap-2 ${
                  testResult.ok
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span className="break-all">{testResult.message}</span>
              </div>
            )}
          </div>

          {/* 语音设置 */}
          <div className="pt-2 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-sky-400" />
                NPC 自动英文朗读（本地免费 TTS）
              </span>
              <input
                type="checkbox"
                checked={draft.autoSpeak}
                onChange={(e) => setDraft({ ...draft, autoSpeak: e.target.checked })}
                className="w-4 h-4 accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span>NPC 语速</span>
                <span className="text-white font-semibold">{draft.speechRate.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.25}
                step={0.05}
                value={draft.speechRate}
                onChange={(e) =>
                  setDraft({ ...draft, speechRate: parseFloat(e.target.value) })
                }
                className="w-full accent-emerald-500"
              />
            </div>
          </div>

          {/* 隐私说明 */}
          <div className="rounded-xl bg-slate-800/60 border border-slate-700/60 px-3 py-2 text-[11px] text-slate-400 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              你的 API Key 仅保存在本机浏览器/手机本地（localStorage），直接请求你填写的服务商，不会上传到任何第三方服务器。
            </span>
          </div>

          {/* Footer Buttons */}
          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl bg-slate-800 hover:bg-slate-700 py-2.5 text-sm font-medium text-slate-300"
            >
              取消
            </button>
            <button
              type="submit"
              className="flex-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20"
            >
              保存配置
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
