import React, { useState } from 'react';
import { Loader2, Sparkles, Wand2, X } from 'lucide-react';
import { CUSTOM_SCENARIO_IDEAS } from '../data/scenarios';
import { generateCustomScenario } from '../services/llm';
import { ApiConfig, NpcScenario } from '../types';

interface AnywhereDoorModalProps {
  apiConfig: ApiConfig;
  onScenarioGenerated: (scenario: NpcScenario) => void;
  onClose: () => void;
}

export const AnywhereDoorModal: React.FC<AnywhereDoorModalProps> = ({
  apiConfig,
  onScenarioGenerated,
  onClose,
}) => {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const scenario = await generateCustomScenario({
        config: apiConfig,
        userPrompt: prompt.trim(),
      });
      onScenarioGenerated(scenario);
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成自定义剧本失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-indigo-400/50 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-indigo-600/25 via-purple-600/20 to-sky-500/20 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
              <Sparkles className="w-3.5 h-3.5" />
              ANYWHERE DOOR · 任意门自定义剧本生成器
            </div>
            <h2 className="text-lg font-extrabold text-white mt-0.5">
              一句话把你的现实场景搬进 Lingo Town
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleGenerate} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 block">
              描述你即将面对（或想挑战）的真实英语场景：
            </label>
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={loading}
              placeholder="例如：下周要面外企 AI 产品经理，面试官会追问我怎么做冷启动和留存指标…"
              className="w-full rounded-2xl bg-slate-800 border border-slate-700 focus:border-indigo-400 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none resize-none"
            />
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-400">
              🔥 热门一键灵感（点一下直接填入）：
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CUSTOM_SCENARIO_IDEAS.map((idea) => (
                <button
                  key={idea.label}
                  type="button"
                  disabled={loading}
                  onClick={() => setPrompt(idea.prompt)}
                  className="text-left rounded-xl bg-slate-800/80 hover:bg-slate-750 border border-slate-700/80 hover:border-indigo-400/50 px-3 py-2 text-xs text-slate-200 transition"
                >
                  <div className="font-bold text-indigo-200">{idea.label}</div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">
                    {idea.prompt}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-indigo-500/10 border border-indigo-400/25 px-3 py-2 text-[11px] text-indigo-200">
            ✨ DeepSeek 将在 5 秒内自动生成：<strong>背景委托便签 + 3 张必学技能牌 + 4 步实战主线（含第 3 步真实刁难插曲）</strong>，并支持战后复盘！
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm text-slate-300 font-medium"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  DeepSeek 正在搭建场景与 3 张技能牌…
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  推开任意门，生成关卡
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
