import React from 'react';
import { Backpack, CheckCircle2, Compass, ScrollText, X } from 'lucide-react';
import {
  BAG_ITEMS,
  QuestProgressState,
  VILLAGE_QUESTS,
} from '../engine/questEngine';

interface QuestBagModalProps {
  questState: QuestProgressState;
  bilingual: boolean;
  onJumpToQuestHint: (questId: string) => void;
  onClose: () => void;
}

export const QuestBagModal: React.FC<QuestBagModalProps> = ({
  questState,
  bilingual,
  onJumpToQuestHint,
  onClose,
}) => {
  const completedCount = Object.values(questState.statuses).filter(
    (s) => s === 'completed'
  ).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-3xl border border-amber-300/35 bg-slate-900 p-5 text-white shadow-2xl">
        {/* Header */}
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-black text-amber-300">
              <ScrollText className="h-5 w-5" />
              Village Quests &amp; Key Bag ({completedCount}/{VILLAGE_QUESTS.length})
            </h3>
            <p className="text-[11px] text-slate-400">
              送咖啡、帮寻宝、聊故事拿钥匙与秘方，一步步开拓 6 大区域！
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Key & Parcel Bag */}
        <div className="mb-4 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-black text-emerald-300">
            <Backpack className="h-4 w-4" />
            Carried Keys &amp; Parcels {bilingual ? '· 随身钥匙与包裹' : ''}
          </div>
          {questState.bag.length === 0 ? (
            <div className="text-[11px] text-slate-400">
              Bag is empty — finish errands to collect keys, recipes &amp; parcels!
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {questState.bag.map((id) => {
                const item = BAG_ITEMS[id];
                return (
                  <div
                    key={id}
                    title={item.descZh}
                    className="flex items-center gap-1.5 rounded-xl border border-emerald-300/30 bg-slate-900/80 px-2.5 py-1.5 text-xs"
                  >
                    <span className="text-base">{item.emoji}</span>
                    <div>
                      <div className="font-bold text-white leading-none">
                        {item.nameEn}
                      </div>
                      {bilingual && (
                        <div className="mt-0.5 text-[10px] text-emerald-200/80">
                          {item.nameZh}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 6 Interconnected Quests */}
        <div className="space-y-2.5">
          {VILLAGE_QUESTS.map((q) => {
            const st = questState.statuses[q.id];
            const done = st === 'completed';
            return (
              <div
                key={q.id}
                className={`rounded-2xl border p-3 transition ${
                  done
                    ? 'border-emerald-400/25 bg-emerald-500/10 opacity-80'
                    : 'border-white/12 bg-white/5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-black text-white">
                      <span>{q.emoji}</span>
                      <span>
                        {q.order}. {q.titleEn}
                      </span>
                    </div>
                    {bilingual && (
                      <div className="mt-0.5 text-[11px] font-semibold text-amber-200/90">
                        {q.titleZh}
                      </div>
                    )}
                  </div>
                  {done ? (
                    <span className="flex shrink-0 items-center gap-1 rounded-xl bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> Done
                    </span>
                  ) : (
                    <button
                      onClick={() => {
                        onJumpToQuestHint(q.id);
                        onClose();
                      }}
                      className="flex shrink-0 items-center gap-1 rounded-xl bg-amber-400/20 border border-amber-400/40 px-2.5 py-1 text-[10px] font-black text-amber-200 hover:bg-amber-400/30"
                    >
                      <Compass className="h-3 w-3" /> Go
                    </button>
                  )}
                </div>

                <p className="mt-1.5 text-[11px] text-slate-300">
                  {bilingual ? q.stepHintZh : q.stepHintEn}
                </p>
                <div className="mt-1.5 inline-block rounded-lg bg-black/30 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  🎁 {q.rewardTextZh}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
