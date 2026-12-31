import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  chatMochiDebriefFollowup,
  generateMochiDebrief,
  MochiDebriefCard,
  SpokenLogEntry,
} from '../services/entrepreneurLlm';
import { playCatMeow, playPawStamp } from '../services/sfx';
import {
  isSttSupported,
  speakEnglish,
  speakMochiChinese,
  startEnglishRecognition,
  stopSpeaking,
  SttSession,
} from '../services/speech';
import { ApiConfig } from '../types';

interface MochiDebriefModalProps {
  apiConfig: ApiConfig;
  logs: SpokenLogEntry[];
  onClaimPracticeReward: () => void;
  onClose: () => void;
}

export const MochiDebriefModal: React.FC<MochiDebriefModalProps> = ({
  apiConfig,
  logs,
  onClaimPracticeReward,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [card, setCard] = useState<MochiDebriefCard | null>(null);
  const [stampedIndices, setStampedIndices] = useState<number[]>([]);
  const [practicingIdx, setPracticingIdx] = useState<number | null>(null);
  const [practiceDraft, setPracticeDraft] = useState('');

  // Free Q&A chat with Mochi
  const [qaHistory, setQaHistory] = useState<
    { sender: 'mochi' | 'user'; text: string; sampleEn?: string }[]
  >([]);
  const [qaInput, setQaInput] = useState('');
  const [qaSending, setQaSending] = useState(false);
  const [listeningZh, setListeningZh] = useState(false);

  const sttRef = useRef<SttSession | null>(null);

  useEffect(() => {
    let alive = true;
    playCatMeow();
    generateMochiDebrief({ config: apiConfig, logs })
      .then((res) => {
        if (!alive) return;
        setCard(res);
        setLoading(false);
        if (apiConfig.autoSpeak) {
          speakMochiChinese(res.praise_zh);
        }
      })
      .catch(() => {
        if (!alive) return;
        setCard({
          praise_zh: '喵~ 老板今天表现超棒，我们挑一句最实用的升级一下吧！',
          upgrades: [
            {
              original_en: logs[logs.length - 1]?.userText || '（今日对话）',
              better_en: 'Could you give me a small discount, please?',
              why_zh: '用 Could you... 开头既礼貌又地道！',
            },
          ],
        });
        setLoading(false);
      });

    return () => {
      alive = false;
      sttRef.current?.abort();
      stopSpeaking();
    };
  }, [apiConfig, logs]);

  const stopMic = () => {
    sttRef.current?.abort();
    sttRef.current = null;
    setPracticingIdx(null);
    setListeningZh(false);
    setPracticeDraft('');
  };

  // Follow-along English practice on an upgraded sentence -> Mochi Paw Stamp +$2!
  const handleStartPractice = (idx: number, targetEn: string) => {
    stopMic();
    setPracticingIdx(idx);
    setPracticeDraft('');

    // Mochi reads the upgraded sentence in cute clear English, then opens EN mic!
    speakEnglish(
      targetEn,
      0.86,
      {
        onEnd: () => {
          if (!isSttSupported()) {
            // Fallback: immediately stamp if browser has no STT
            stampUpgrade(idx);
            return;
          }
          let done = false;
          const finish = (spoken: string) => {
            if (done) return;
            done = true;
            sttRef.current?.abort();
            sttRef.current = null;
            setPracticingIdx(null);
            if (spoken.trim().split(/\s+/).length >= 2) {
              stampUpgrade(idx);
            }
          };

          let timer: number | null = null;
          sttRef.current = startEnglishRecognition(
            {
              onInterim: (txt) => {
                setPracticeDraft(txt);
                if (timer !== null) window.clearTimeout(timer);
                timer = window.setTimeout(() => finish(txt), 1500);
              },
              onFinal: (txt) => {
                if (timer !== null) window.clearTimeout(timer);
                finish(txt);
              },
              onError: () => {
                setPracticingIdx(null);
              },
              onEnd: () => {
                if (!done) setPracticingIdx(null);
              },
            },
            { continuous: true, lang: 'en-US' }
          );
        },
      },
      'mochi_en'
    );
  };

  const stampUpgrade = (idx: number) => {
    if (stampedIndices.includes(idx)) return;
    setStampedIndices((prev) => [...prev, idx]);
    playPawStamp();
    speakMochiChinese('喵~ 老板念得太标准啦！盖个猫爪印，奖励两块钱！');
    onClaimPracticeReward();
  };

  const handleSendQa = async (raw: string) => {
    const clean = raw.trim();
    if (!clean || qaSending) return;
    stopMic();
    setQaInput('');
    setQaSending(true);
    setQaHistory((prev) => [...prev, { sender: 'user', text: clean }]);
    try {
      const res = await chatMochiDebriefFollowup({
        config: apiConfig,
        logs,
        history: qaHistory.map((m) => ({ sender: m.sender, text: m.text })),
        question: clean,
      });
      setQaHistory((prev) => [
        ...prev,
        { sender: 'mochi', text: res.reply_zh, sampleEn: res.sample_en },
      ]);
      playCatMeow();
      speakMochiChinese(res.reply_zh, {
        onEnd: () => {
          if (res.sample_en) {
            speakEnglish(res.sample_en, 0.88, undefined, 'mochi_en');
          }
        },
      });
    } catch {
      setQaHistory((prev) => [
        ...prev,
        { sender: 'mochi', text: '喵~ 网络稍微打了个盹，老板再问我一次吧！' },
      ]);
    } finally {
      setQaSending(false);
    }
  };

  const toggleZhQaMic = () => {
    if (listeningZh) {
      stopMic();
      return;
    }
    if (!isSttSupported()) return;
    stopMic();
    stopSpeaking();
    setListeningZh(true);
    let sent = false;
    let timer: number | null = null;
    sttRef.current = startEnglishRecognition(
      {
        onInterim: (txt) => {
          setQaInput(txt);
          if (timer !== null) window.clearTimeout(timer);
          timer = window.setTimeout(() => {
            if (sent) return;
            sent = true;
            handleSendQa(txt);
          }, 1400);
        },
        onFinal: (txt) => {
          if (sent || !txt.trim()) return;
          sent = true;
          if (timer !== null) window.clearTimeout(timer);
          handleSendQa(txt);
        },
        onError: () => setListeningZh(false),
        onEnd: () => setListeningZh(false),
      },
      { continuous: true, lang: 'zh-CN' }
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md">
      <div className="flex max-h-[86vh] w-full max-w-lg flex-col rounded-3xl border border-orange-300/40 bg-gradient-to-b from-slate-900 to-slate-950 p-5 text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-400 to-amber-300 text-2xl shadow-lg">
              🐱
            </div>
            <div>
              <h3 className="text-base font-black text-orange-300">
                Mochi&apos;s Cozy Chat Review · 店猫互动复盘
              </h3>
              <p className="text-[11px] text-slate-400">
                已记录你今天亲口说的 {logs.length} 句真实英文 · 跟读盖爪章 +$2，随时用中文追问！
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              stopMic();
              stopSpeaking();
              onClose();
            }}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="mt-3 flex-1 space-y-3 overflow-y-auto pr-1">
          {loading || !card ? (
            <div className="flex flex-col items-center justify-center py-10 text-xs text-orange-200">
              <Loader2 className="mb-2 h-6 w-6 animate-spin text-orange-400" />
              Mochi 正在翻开猫猫小本本整理你今天说的英文...
            </div>
          ) : (
            <>
              {/* Mochi Praise Bubble */}
              <div className="flex items-start justify-between gap-2 rounded-2xl border border-orange-400/30 bg-orange-500/12 p-3 text-xs">
                <p className="leading-relaxed text-orange-100">{card.praise_zh}</p>
                <button
                  onClick={() => speakMochiChinese(card.praise_zh)}
                  className="shrink-0 rounded-xl bg-white/10 p-1.5 hover:bg-white/20"
                  title="听 Mochi 再说一遍"
                >
                  <Volume2 className="h-3.5 w-3.5 text-orange-300" />
                </button>
              </div>

              {/* 1-2 Real Utterance Upgrade Cards with Interactive Practice */}
              <div className="space-y-2.5">
                {card.upgrades.map((u, idx) => {
                  const stamped = stampedIndices.includes(idx);
                  const practicing = practicingIdx === idx;
                  return (
                    <div
                      key={idx}
                      className="rounded-2xl border border-white/10 bg-white/5 p-3 text-xs"
                    >
                      <div className="text-[11px] text-slate-400">
                        你刚才说：<span className="text-slate-200">&ldquo;{u.original_en}&rdquo;</span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="text-sm font-bold text-emerald-300">
                          ✨ {u.better_en}
                        </div>
                        <button
                          onClick={() => speakEnglish(u.better_en, 0.86, undefined, 'mochi_en')}
                          className="shrink-0 rounded-xl bg-white/10 p-1.5 hover:bg-white/20"
                        >
                          <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-amber-200/90">🐾 {u.why_zh}</p>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        {stamped ? (
                          <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 px-3 py-1 text-[11px] font-black text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" /> 🐾 已盖猫爪章 (+$2)
                          </span>
                        ) : practicing ? (
                          <div className="flex flex-1 items-center justify-between rounded-xl bg-emerald-500/15 px-3 py-1.5 text-[11px] text-emerald-200">
                            <span>
                              🎙️ {practiceDraft || '听完 Mochi 后跟着大声读出来...'}
                            </span>
                            <button
                              onClick={() => stampUpgrade(idx)}
                              className="ml-2 rounded-lg bg-emerald-400 px-2 py-0.5 text-[10px] font-black text-slate-950"
                            >
                              完成
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleStartPractice(idx, u.better_en)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:bg-emerald-400 transition"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            🎙️ 听完跟 Mochi 读一遍 (+$2)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Interactive Free Q&A Thread with Mochi */}
              {qaHistory.length > 0 && (
                <div className="space-y-2 border-t border-white/10 pt-2.5">
                  {qaHistory.map((m, i) => (
                    <div
                      key={i}
                      className={`rounded-2xl px-3 py-2 text-xs ${
                        m.sender === 'user'
                          ? 'ml-10 bg-sky-500/20 text-sky-100'
                          : 'mr-6 bg-orange-500/15 border border-orange-400/25 text-orange-100'
                      }`}
                    >
                      <div>{m.text}</div>
                      {m.sampleEn && (
                        <div className="mt-1 flex items-center justify-between gap-2 rounded-xl bg-black/25 px-2.5 py-1.5 text-emerald-300 font-semibold">
                          <span>{m.sampleEn}</span>
                          <button
                            onClick={() =>
                              speakEnglish(m.sampleEn!, 0.86, undefined, 'mochi_en')
                            }
                            className="rounded-lg bg-white/10 p-1 hover:bg-white/20"
                          >
                            <Volume2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer: Ask Mochi any follow-up question in Chinese voice or text! */}
        <div className="mt-3 border-t border-white/10 pt-3">
          <div className="mb-1.5 flex flex-wrap gap-1.5 text-[10px]">
            {[
              '为什么不能加 a？',
              '砍价还有更礼貌的说法吗？',
              '刚才老外说的那句啥意思？',
            ].map((preset) => (
              <button
                key={preset}
                onClick={() => handleSendQa(preset)}
                className="rounded-lg bg-white/8 px-2 py-1 text-slate-300 hover:bg-white/15 hover:text-white"
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleZhQaMic}
              className={`shrink-0 rounded-2xl px-3 py-2 text-xs font-black transition ${
                listeningZh
                  ? 'bg-rose-500 text-white animate-pulse'
                  : 'bg-orange-400 text-slate-950 hover:bg-orange-300'
              }`}
            >
              {listeningZh ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              value={qaInput}
              onChange={(e) => setQaInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendQa(qaInput)}
              placeholder="用中文语音或打字追问 Mochi（例如：为什么 beans 不加 a？）"
              className="min-w-0 flex-1 rounded-2xl border border-white/15 bg-slate-800 px-3 py-2 text-xs text-white outline-none focus:border-orange-400"
            />
            <button
              onClick={() => handleSendQa(qaInput)}
              disabled={qaSending || !qaInput.trim()}
              className="shrink-0 rounded-2xl bg-amber-400 p-2 text-slate-950 disabled:opacity-40"
            >
              {qaSending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
