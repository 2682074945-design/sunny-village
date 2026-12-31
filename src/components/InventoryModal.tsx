import React from 'react';
import { Backpack, Sparkles, Volume2, X } from 'lucide-react';
import { InventoryItem } from '../types';
import { speakEnglish } from '../services/speech';

interface InventoryModalProps {
  items: InventoryItem[];
  speechRate: number;
  onClose: () => void;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  items,
  speechRate,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-amber-400/45 shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
        <div className="px-5 py-4 bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-emerald-500/15 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Backpack className="w-3.5 h-3.5" />
              LOOT INVENTORY · 战利品背包
            </div>
            <h2 className="text-lg font-extrabold text-white mt-0.5">
              你在小镇赢得的实物（{items.length} 件）
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto">
          {items.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <div className="text-3xl">🎒</div>
              <div className="text-sm font-semibold text-slate-300">
                背包还是空的
              </div>
              <div className="text-xs text-slate-400">
                在咖啡馆、面包房或药房完成对话并付款，3D 实物会直接飞进这里！
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => speakEnglish(item.nameEn, speechRate)}
                  className="rounded-2xl bg-slate-800/80 hover:bg-slate-750 border border-slate-700/80 hover:border-amber-400/50 p-3 text-left transition group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-2xl">{item.emoji}</span>
                    <Volume2 className="w-4 h-4 text-slate-400 group-hover:text-emerald-400 shrink-0" />
                  </div>
                  <div className="text-sm font-extrabold text-white mt-1.5">
                    {item.nameEn}
                  </div>
                  <div className="text-xs text-amber-200/90">{item.nameZh}</div>
                  <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-emerald-400" />
                    购于 {item.shopNameZh}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
