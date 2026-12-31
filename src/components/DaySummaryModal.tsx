import React from 'react';
import {
  ArrowRight,
  Coins,
  Coffee,
  Sparkles,
  Star,
  Sunrise,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import { BusinessState, SHOP_UPGRADES } from '../engine/businessEngine';
import { speakEnglish } from '../services/speech';

export interface DailyLedgerStats {
  dayCompleted: number;
  cupsServed: number;
  revenue: number;
  expenses: number;
  naturalEnglishTips: number;
  bestSpokenEn: string | null;
  upgradeTipEn: string | null;
  upgradeTipZh: string | null;
}

interface DaySummaryModalProps {
  stats: DailyLedgerStats;
  business: BusinessState;
  bilingual: boolean;
  speechRate: number;
  onOpenMochiDebrief: () => void;
  onStartNextDay: () => void;
}

export const DaySummaryModal: React.FC<DaySummaryModalProps> = ({
  stats,
  business,
  bilingual,
  speechRate,
  onOpenMochiDebrief,
  onStartNextDay,
}) => {
  const netProfit = Math.round((stats.revenue - stats.expenses) * 100) / 100;
  const nextUpgrade = SHOP_UPGRADES.find(
    (u) => !business.unlockedUpgrades.includes(u.id)
  );
  const upgradePct = nextUpgrade
    ? Math.min(100, Math.round((business.coins / nextUpgrade.cost) * 100))
    : 100;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md">
      <div className="w-full max-w-md rounded-3xl border border-amber-300/35 bg-gradient-to-b from-slate-900 to-slate-950 p-5 text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-black text-amber-300">
              <Sunrise className="h-3.5 w-3.5" />
              DAY {stats.dayCompleted} CLOSED
            </div>
            <h2 className="mt-1.5 text-xl font-black text-white">
              Daily Cash Register
              {bilingual && (
                <span className="ml-2 text-sm font-semibold text-slate-400">
                  今日营业结算
                </span>
              )}
            </h2>
          </div>
          <div className="rounded-2xl bg-amber-400/15 px-3 py-2 text-right border border-amber-400/30">
            <div className="text-[10px] font-bold text-amber-200">BALANCE</div>
            <div className="text-lg font-black text-amber-300">
              ${business.coins.toFixed(1)}
            </div>
          </div>
        </div>

        {/* Ledger Numbers */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Coffee className="h-3.5 w-3.5 text-amber-300" />
              Revenue {bilingual ? '营收' : ''} ({stats.cupsServed} cups)
            </div>
            <div className="mt-1 text-lg font-black text-emerald-300">
              +${stats.revenue.toFixed(1)}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Coins className="h-3.5 w-3.5 text-rose-300" />
              Costs {bilingual ? '成本' : ''}
            </div>
            <div className="mt-1 text-lg font-black text-rose-300">
              -${stats.expenses.toFixed(1)}
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-3">
            <div className="flex items-center gap-1 text-[11px] text-emerald-200">
              <Sparkles className="h-3.5 w-3.5" />
              English Tips {bilingual ? '口语小费' : ''}
            </div>
            <div className="mt-1 text-lg font-black text-amber-300">
              +${stats.naturalEnglishTips.toFixed(1)}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
              Net Profit {bilingual ? '净赚' : ''}
            </div>
            <div
              className={`mt-1 text-lg font-black ${
                netProfit >= 0 ? 'text-white' : 'text-rose-300'
              }`}
            >
              {netProfit >= 0 ? '+' : ''}${netProfit.toFixed(1)}
            </div>
          </div>
        </div>

        {/* Next Upgrade Goal Bar */}
        {nextUpgrade && (
          <div className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-bold text-amber-200">
                <TrendingUp className="h-3.5 w-3.5" />
                Next Goal: {nextUpgrade.emoji} {nextUpgrade.nameEn}
              </span>
              <span className="font-black text-amber-300">
                ${business.coins.toFixed(1)} / ${nextUpgrade.cost}
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all"
                style={{ width: `${upgradePct}%` }}
              />
            </div>
          </div>
        )}

        {/* Lightweight Language Highlight (Embedded naturally into the ledger!) */}
        <div className="mt-3 space-y-2 rounded-2xl border border-sky-400/25 bg-sky-500/10 p-3">
          <div className="text-[11px] font-black uppercase tracking-wide text-sky-300">
            🗣️ Today&apos;s Speaking Highlight {bilingual ? '· 今日口语沉淀' : ''}
          </div>

          {stats.bestSpokenEn ? (
            <div className="rounded-xl bg-black/25 px-3 py-2 text-xs">
              <div className="text-[10px] font-bold text-emerald-300">
                ★ You said this naturally:
              </div>
              <div className="mt-0.5 font-semibold text-white">
                &ldquo;{stats.bestSpokenEn}&rdquo;
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-300">
              Try speaking 1 extra line to Ben or Leo tomorrow for bonus tips!
            </div>
          )}

          {stats.upgradeTipEn && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-black/25 px-3 py-2 text-xs">
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-amber-300">
                  🚀 Try tomorrow {bilingual ? '明日升级一句' : ''}:
                </div>
                <div className="mt-0.5 font-semibold text-white">
                  {stats.upgradeTipEn}
                </div>
                {bilingual && stats.upgradeTipZh && (
                  <div className="text-[10px] text-slate-400">{stats.upgradeTipZh}</div>
                )}
              </div>
              <button
                onClick={() => speakEnglish(stats.upgradeTipEn!, speechRate)}
                className="shrink-0 rounded-xl bg-white/10 p-2 hover:bg-white/20"
                title="Listen"
              >
                <Volume2 className="h-4 w-4 text-sky-300" />
              </button>
            </div>
          )}
        </div>

        {/* Interactive Mochi Debrief + Next Day CTA */}
        <div className="mt-4 flex flex-col gap-2">
          <button
            onClick={onOpenMochiDebrief}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-orange-400/45 bg-orange-500/20 py-2.5 text-xs font-black text-orange-200 hover:bg-orange-500/30 transition"
          >
            🐱 Chat with Mochi to Review Today (+$2 Bonus)
            {bilingual ? ' · 和店猫互动复盘' : ''}
          </button>

          <button
            onClick={onStartNextDay}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-emerald-400 py-3 text-sm font-black text-slate-950 shadow-lg hover:brightness-105 transition"
          >
            <span>
              ☀️ Open Day {stats.dayCompleted + 1}
              {bilingual ? ` · 开启第 ${stats.dayCompleted + 1} 天营业` : ''}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
