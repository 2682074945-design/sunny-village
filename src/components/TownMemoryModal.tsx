import React, { useState } from 'react';
import {
  BookmarkCheck,
  Brain,
  Plus,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { TownMemoryState } from '../types';
import { speakEnglish } from '../services/speech';

interface TownMemoryModalProps {
  memory: TownMemoryState;
  speechRate: number;
  onAddManualFact: (text: string) => void;
  onRemoveFact: (id: string) => void;
  onClose: () => void;
}

export const TownMemoryModal: React.FC<TownMemoryModalProps> = ({
  memory,
  speechRate,
  onAddManualFact,
  onRemoveFact,
  onClose,
}) => {
  const [newFact, setNewFact] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFact.trim()) return;
    onAddManualFact(newFact.trim());
    setNewFact('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-sky-400/40 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="px-5 py-4 bg-gradient-to-r from-sky-500/20 via-indigo-500/15 to-emerald-500/15 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
              <Brain className="w-3.5 h-3.5" />
              SHARED TOWN MEMORY · 小镇共享记忆 & 技能词本
            </div>
            <h2 className="text-lg font-extrabold text-white mt-0.5">
              居民对你的印象（全镇 NPC 互通）
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* 居民记忆列表 */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-sky-300">
              🧠 小镇居民记得你的事（{memory.facts.length} 条）
            </div>
            <p className="text-[11px] text-slate-400">
              每通关一家店会自动提炼记忆，你也可以手动写下自己的设定（如“我正在准备去澳洲旅游”），所有 NPC 聊起天来都会记得你！
            </p>

            <form onSubmit={handleAdd} className="flex gap-2">
              <input
                type="text"
                value={newFact}
                onChange={(e) => setNewFact(e.target.value)}
                placeholder="手动添加一条居民记忆，如：爱喝燕麦奶、正在准备外企面试…"
                className="flex-1 rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                disabled={!newFact.trim()}
                className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold disabled:opacity-40 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                写入记忆
              </button>
            </form>

            {memory.facts.length === 0 ? (
              <div className="rounded-xl bg-slate-800/50 border border-slate-800 p-4 text-center text-xs text-slate-400">
                还没有小镇记忆——先去任意一家店通关，或在上方写一条你的个人设定吧！
              </div>
            ) : (
              <div className="space-y-1.5">
                {memory.facts.map((fact) => (
                  <div
                    key={fact.id}
                    className="rounded-xl bg-slate-800/75 border border-slate-700/70 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 mr-2 font-semibold">
                        {fact.sourceShopZh}
                      </span>
                      <span className="text-slate-100">{fact.text}</span>
                    </div>
                    <button
                      onClick={() => onRemoveFact(fact.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 shrink-0"
                      title="忘掉这条记忆"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 实战中亲口点亮过的技能牌词本 */}
          <div className="space-y-2.5 pt-2 border-t border-slate-800">
            <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <BookmarkCheck className="w-4 h-4" />
              你在实战中亲口点亮的技能牌（{memory.masteredSkills.length} 个）
            </div>

            {memory.masteredSkills.length === 0 ? (
              <div className="rounded-xl bg-slate-800/50 border border-slate-800 p-4 text-center text-xs text-slate-400">
                在对话中亲口说出本局的 3 张技能牌，就会自动收录到这里！
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {memory.masteredSkills.map((sk) => (
                  <button
                    key={sk.phrase}
                    onClick={() => speakEnglish(sk.phrase, speechRate)}
                    className="rounded-xl bg-slate-800/80 hover:bg-slate-750 border border-amber-400/25 p-2.5 text-left transition group"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-amber-200">
                        {sk.phrase}
                      </span>
                      <Volume2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-400 shrink-0" />
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 flex items-center justify-between">
                      <span>{sk.zh}</span>
                      <span className="text-[10px] text-slate-500">{sk.shopNameZh}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
