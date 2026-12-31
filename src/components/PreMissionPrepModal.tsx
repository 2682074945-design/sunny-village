import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  MessageSquareText,
  MicOff,
  Sparkles,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { NpcScenario, TownMemoryFact } from '../types';
import { playStepDing } from '../services/sfx';
import {
  speakEnglish,
  startEnglishRecognition,
  stopSpeaking,
  SttSession,
} from '../services/speech';

interface PreMissionPrepModalProps {
  scenario: NpcScenario;
  speechRate: number;
  memoryFacts: TownMemoryFact[];
  onStartDialogue: (warmedSkillIds: string[]) => void;
  onClose: () => void;
}

export const PreMissionPrepModal: React.FC<PreMissionPrepModalProps> = ({
  scenario,
  speechRate,
  memoryFacts,
  onStartDialogue,
  onClose,
}) => {
  const [warmedIds, setWarmedIds] = useState<string[]>([]);
  const [echoListeningId, setEchoListeningId] = useState<string | null>(null);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [heardMap, setHeardMap] = useState<Record<string, string>>({});
  const sttRef = useRef<SttSession | null>(null);
  const echoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (echoTimerRef.current !== null) window.clearTimeout(echoTimerRef.current);
      sttRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  const markWarmed = (id: string) => {
    setWarmedIds((prev) => {
      if (prev.includes(id)) return prev;
      playStepDing();
      return [...prev, id];
    });
  };

  const stopAllAudio = () => {
    if (echoTimerRef.current !== null) {
      window.clearTimeout(echoTimerRef.current);
      echoTimerRef.current = null;
    }
    sttRef.current?.abort();
    sttRef.current = null;
    stopSpeaking();
    setEchoListeningId(null);
    setRecordingId(null);
  };

  const startRecForSkill = (id: string) => {
    setRecordingId(id);
    const session = startEnglishRecognition(
      {
        onInterim: (txt) => {
          setHeardMap((prev) => ({ ...prev, [id]: txt }));
        },
        onFinal: (txt) => {
          setHeardMap((prev) => ({ ...prev, [id]: txt }));
          markWarmed(id);
        },
        onError: () => {
          setRecordingId(null);
        },
        onEnd: () => {
          setRecordingId(null);
          sttRef.current = null;
        },
      },
      { continuous: false }
    );

    if (!session) {
      setRecordingId(null);
    } else {
      sttRef.current = session;
    }
  };

  /** 一键回声带读：0.8x 读完自动开麦，趁余音跟读直接装入卡槽！ */
  const handleEchoWarmup = (id: string, phrase: string) => {
    if (recordingId === id) {
      sttRef.current?.stop();
      setRecordingId(null);
      return;
    }
    stopAllAudio();
    setEchoListeningId(id);
    speakEnglish(phrase, 0.8, {
      onEnd: () => {
        setEchoListeningId(null);
        echoTimerRef.current = window.setTimeout(() => {
          startRecForSkill(id);
        }, 220);
      },
    });
  };

  const handleListenOnly = (id: string, phrase: string) => {
    stopAllAudio();
    speakEnglish(phrase, speechRate);
    markWarmed(id);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3 sm:p-5">
      <div className="w-full max-w-xl rounded-3xl bg-slate-900 border border-emerald-500/40 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-500/20 via-teal-500/10 to-amber-500/15 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Zap className="w-3.5 h-3.5" />
              进店前 20 秒准备 · 明确背景 + 一键回声带读装备技能牌
            </div>
            <h2 className="text-lg font-extrabold text-white mt-0.5">
              {scenario.shopNameZh}（{scenario.shopName}）
            </h2>
          </div>
          <button
            onClick={() => {
              stopAllAudio();
              onClose();
            }}
            className="p-2 rounded-xl bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="rounded-2xl bg-slate-800/85 border border-amber-400/35 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <MessageSquareText className="w-4 h-4" />
                <span>{scenario.brief.senderName}</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-200 border border-amber-400/30">
                {scenario.brief.senderTag}
              </span>
            </div>

            <p className="text-xs sm:text-sm text-white leading-relaxed">
              {scenario.brief.storyZh}
            </p>

            <div className="pt-1 space-y-1">
              <div className="text-[11px] font-semibold text-slate-400">
                今日进店要办成的 3 件事：
              </div>
              {scenario.brief.checklistZh.map((item, i) => (
                <div
                  key={i}
                  className="text-xs text-slate-200 flex items-start gap-1.5"
                >
                  <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                本局 3 张技能牌（进店亲口说出触发「★ 地道暴击 +50 XP」！）
              </div>
              <span className="text-[11px] text-slate-400">
                已预热 {warmedIds.length}/{scenario.targetSkills.length}
              </span>
            </div>

            <div className="space-y-2">
              {scenario.targetSkills.map((sk) => {
                const isWarmed = warmedIds.includes(sk.id);
                const isEchoing = echoListeningId === sk.id;
                const isRec = recordingId === sk.id;
                const heard = heardMap[sk.id];
                return (
                  <div
                    key={sk.id}
                    className={`rounded-2xl p-3 border transition space-y-1.5 ${
                      isWarmed
                        ? 'bg-emerald-500/12 border-emerald-400/50'
                        : 'bg-slate-800/70 border-slate-700/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-sm font-extrabold text-white flex items-center gap-1.5 flex-wrap">
                          <span>{sk.phrase}</span>
                          {isWarmed && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300 font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              已装入卡槽
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-sky-300">{sk.zh}</div>
                        <div className="text-[11px] text-slate-400">💡 {sk.tip}</div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleListenOnly(sk.id, sk.phrase)}
                          className="p-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-sky-300"
                          title="只听发音"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEchoWarmup(sk.id, sk.phrase)}
                          className={`flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold transition ${
                            isRec
                              ? 'bg-rose-500 text-white mic-recording'
                              : isEchoing
                                ? 'bg-amber-400 text-slate-950 animate-pulse'
                                : isWarmed
                                  ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          }`}
                          title="先 0.8x 读一遍，读完自动开麦让你趁余音跟读"
                        >
                          {isRec ? (
                            <>
                              <MicOff className="w-3.5 h-3.5" />
                              跟读中…
                            </>
                          ) : isEchoing ? (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              先听…
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              回声带读
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {heard && (
                      <div className="text-[11px] text-emerald-300/90 bg-slate-950/50 rounded-lg px-2.5 py-1">
                        🎤 跟读识别：{heard}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {memoryFacts.length > 0 && (
            <div className="rounded-xl bg-indigo-500/12 border border-indigo-400/35 px-3 py-2 text-xs text-indigo-200">
              🧠 <strong>小镇共享记忆已生效：</strong>
              {scenario.npcName} 可能会提到「{memoryFacts[0].text}」等小镇传闻哦！
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-900/95 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              stopAllAudio();
              onStartDialogue(warmedIds);
            }}
            className="text-xs text-slate-400 hover:text-white px-2 py-1"
          >
            跳过预热直接聊 →
          </button>

          <button
            type="button"
            onClick={() => {
              stopAllAudio();
              onStartDialogue(warmedIds);
            }}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-extrabold shadow-lg shadow-emerald-500/25"
          >
            带着技能牌进店开聊
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
