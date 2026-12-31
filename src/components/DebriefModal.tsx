import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { DebriefReport, LearningStage, NpcScenario } from '../types';
import {
  speakEnglish,
  startEnglishRecognition,
  stopSpeaking,
  SttSession,
} from '../services/speech';

interface DebriefModalProps {
  scenario: NpcScenario;
  nextScenario?: NpcScenario;
  currentStage: LearningStage;
  report: DebriefReport | null;
  loading: boolean;
  speechRate: number;
  onRetryNextStage?: (nextStage: LearningStage) => void;
  onGoNextShop?: (next: NpcScenario) => void;
  onClose: () => void;
}

export const DebriefModal: React.FC<DebriefModalProps> = ({
  scenario,
  nextScenario,
  currentStage,
  report,
  loading,
  speechRate,
  onRetryNextStage,
  onGoNextShop,
  onClose,
}) => {
  const [practicedMap, setPracticedMap] = useState<Record<number, string>>({});
  const [recordingIdx, setRecordingIdx] = useState<number | null>(null);
  const sttRef = useRef<SttSession | null>(null);

  useEffect(() => {
    return () => {
      sttRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  const handlePracticeSpeak = (idx: number) => {
    if (recordingIdx === idx) {
      sttRef.current?.stop();
      setRecordingIdx(null);
      return;
    }

    sttRef.current?.abort();
    stopSpeaking();
    setRecordingIdx(idx);

    const session = startEnglishRecognition({
      onInterim: (txt) => {
        setPracticedMap((prev) => ({ ...prev, [idx]: txt }));
      },
      onFinal: (txt) => {
        setPracticedMap((prev) => ({ ...prev, [idx]: txt }));
      },
      onError: (_code, _msg) => {
        setRecordingIdx(null);
      },
      onEnd: (_hadText) => {
        setRecordingIdx(null);
        sttRef.current = null;
      },
    });

    if (!session) {
      setRecordingIdx(null);
    } else {
      sttRef.current = session;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3 sm:p-5">
      <div className="w-full max-w-xl rounded-3xl bg-slate-900 border border-emerald-500/40 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* 顶部庆祝头图 */}
        <div className="relative px-5 py-4 bg-gradient-to-r from-emerald-500/20 via-teal-500/15 to-sky-500/20 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              <Sparkles className="w-3.5 h-3.5" />
              MISSION DEBRIEF · 店铺已点亮上色
            </div>
            <h2 className="text-lg font-extrabold text-white mt-0.5">
              {scenario.shopNameZh}（{scenario.shopName}）战后口语复盘
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 内容区 */}
        <div className="p-5 overflow-y-auto space-y-4">
          {loading || !report ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-300">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
              <div className="text-sm font-semibold">
                DeepSeek 正在整理你的本局口语表现与地道升级建议...
              </div>
              <div className="text-xs text-slate-400">
                对话中零打断，通关后一次性精准复盘
              </div>
            </div>
          ) : (
            <>
              {/* 星级 & 有效开口输出统计 */}
              <div className="rounded-2xl bg-slate-800/75 border border-slate-700/80 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-5 h-5 ${
                          s <= report.stars
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-slate-600'
                        }`}
                      />
                    ))}
                    <span className="ml-1.5 text-xs font-bold text-amber-300">
                      沟通通关
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 font-semibold border border-emerald-500/30">
                      本局输出 {report.word_count} 英文词
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 font-semibold border border-sky-500/30">
                      完成 {report.turns_count} 轮对话
                    </span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {report.summary_zh}
                </p>
              </div>

              {/* 表达升级对照（You said -> Native says + 立刻跟读） */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  表达升级对照（挑出最值钱的几句 · 听完立刻跟读一遍）
                </div>
                {report.upgrades.map((item, idx) => {
                  const practiced = practicedMap[idx];
                  const isRec = recordingIdx === idx;
                  return (
                    <div
                      key={idx}
                      className="rounded-2xl bg-slate-800/60 border border-slate-700/70 p-3.5 space-y-2"
                    >
                      <div className="text-xs text-slate-400">
                        <span className="inline-block px-1.5 py-0.5 rounded bg-slate-700/80 text-slate-300 mr-2 text-[10px]">
                          你刚才说
                        </span>
                        <span className="line-through decoration-slate-500/80">
                          {item.you_said}
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-bold text-emerald-300 leading-snug">
                          <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 mr-2 text-[10px] font-semibold align-middle">
                            老外会说
                          </span>
                          {item.native_says}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => speakEnglish(item.native_says, speechRate)}
                            className="p-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-sky-300"
                            title="听地道示范"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handlePracticeSpeak(idx)}
                            className={`flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold transition ${
                              isRec
                                ? 'bg-rose-500 text-white mic-recording'
                                : practiced
                                  ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                            }`}
                            title="跟着开口念一遍"
                          >
                            {isRec ? (
                              <>
                                <MicOff className="w-3.5 h-3.5" />
                                停止
                              </>
                            ) : practiced ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                已跟读
                              </>
                            ) : (
                              <>
                                <Mic className="w-3.5 h-3.5" />
                                跟读
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-slate-300">{item.why_zh}</p>

                      {practiced && (
                        <div className="text-[11px] text-emerald-300/90 bg-emerald-500/10 rounded-lg px-2.5 py-1.5">
                          🎤 你的跟读识别：{practiced}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 本场景带走的词块 */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <BookmarkCheck className="w-3.5 h-3.5 text-amber-400" />
                  本场景带走的地道词块（已自动收入小镇词本）
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {report.takeaways.map((p) => (
                    <button
                      key={p.en}
                      onClick={() => speakEnglish(p.en, speechRate)}
                      className="rounded-xl bg-slate-800/80 hover:bg-slate-750 border border-slate-700 p-2.5 text-left transition group"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-amber-200 group-hover:text-amber-100">
                          {p.en}
                        </span>
                        <Volume2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-400 shrink-0" />
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">{p.zh}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 小镇共享记忆更新 */}
              {report.new_memories && report.new_memories.length > 0 && (
                <div className="rounded-2xl bg-indigo-500/12 border border-indigo-400/35 p-3.5 space-y-1.5">
                  <div className="text-xs font-bold text-indigo-300">
                    🧠 小镇居民已记住你的新印象（下家店可能会聊起哦！）
                  </div>
                  {report.new_memories.map((m, i) => (
                    <div key={i} className="text-xs text-indigo-100">
                      • {m}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* 底部按钮：返回 / 晋级下一阶段（挖空或脱稿！） / 前往下一关 */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={onClose}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs sm:text-sm font-medium text-slate-200"
          >
            回到 3D 场景
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {currentStage < 3 && onRetryNextStage && (
              <button
                onClick={() => onRetryNextStage((currentStage + 1) as LearningStage)}
                className="px-3.5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold shadow"
              >
                {currentStage === 1
                  ? '🧩 趁热打铁：挑战第2阶挖空复述'
                  : '🔥 趁热打铁：挑战第3阶完全脱稿'}
              </button>
            )}

            {nextScenario && onGoNextShop && (
              <button
                onClick={() => onGoNextShop(nextScenario)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs sm:text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20"
              >
                下一关：{nextScenario.shopNameZh}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
