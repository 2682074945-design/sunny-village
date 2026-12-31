// 《动森 / 洛克王国》游戏浮空对话气泡 + 底部极简语音控制胶囊
// 对话气泡直接浮在 NPC、主角小老板、胖橘猫 Mochi 头旁，告别大黑盒子！
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Headphones,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  askMochiBuddy,
  EntrepreneurChatMsg,
  MochiWhisperResult,
} from '../services/entrepreneurLlm';
import { lookupWordZh } from '../data/miniDict';
import { DialogueAnchors } from '../scene/EntrepreneurScene';
import { playCatMeow } from '../services/sfx';
import {
  isSttSupported,
  speakEnglish,
  speakMochiChinese,
  startEnglishRecognition,
  stopSpeaking,
  SttSession,
  VoiceProfile,
} from '../services/speech';
import { evaluateTurnEnd, TurnEvaluation } from '../services/turnDetector';
import { ApiConfig } from '../types';

export interface DialogueHintData {
  keywords: string[];
  clozeEn: string;
  fullEn: string;
  fullZh: string;
}

type DialoguePhase =
  | 'idle'
  | 'npc_speaking'
  | 'listening_en'
  | 'waiting_ai'
  | 'listening_mochi_zh'
  | 'waiting_mochi';

interface VillageDialogueBarProps {
  npcName: string;
  npcBadgeEn: string;
  npcBadgeZh?: string;
  voiceProfile?: VoiceProfile;
  contextDesc: string;
  anchors?: DialogueAnchors | null;
  messages: EntrepreneurChatMsg[];
  hint: DialogueHintData;
  priorSkillAssists?: number;
  gentleTip?: { en: string; zh: string } | null;
  onDismissTip?: () => void;
  apiConfig: ApiConfig;
  bilingual: boolean;
  isSending: boolean;
  retryingSkillLabel?: string | null;
  actionBanner?: React.ReactNode;
  onSendUserText: (text: string, usedHelp: boolean) => void;
  onNpcSpeakingChange: (speaking: boolean) => void;
  onNpcAudioStart?: () => void;
  onMochiReact?: () => void;
  onMochiWhisperActiveChange?: (active: boolean) => void;
  onClose: () => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const VillageDialogueBar: React.FC<VillageDialogueBarProps> = ({
  npcName,
  npcBadgeEn,
  npcBadgeZh,
  voiceProfile = 'customer',
  contextDesc,
  anchors,
  messages,
  hint,
  priorSkillAssists = 0,
  gentleTip,
  onDismissTip,
  apiConfig,
  bilingual,
  isSending,
  retryingSkillLabel,
  actionBanner,
  onSendUserText,
  onNpcSpeakingChange,
  onNpcAudioStart,
  onMochiReact,
  onMochiWhisperActiveChange,
  onClose,
}) => {
  const [phase, setPhase] = useState<DialoguePhase>('idle');
  const [autoMic, setAutoMic] = useState(true);
  const [inputText, setInputText] = useState('');
  const [liveText, setLiveText] = useState('');
  const [turnEval, setTurnEval] = useState<TurnEvaluation | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [usedHelpThisTurn, setUsedHelpThisTurn] = useState(false);
  const [showSubtitle, setShowSubtitle] = useState(!apiConfig.delayedSubtitles);
  const [lookedUpWord, setLookedUpWord] = useState<{
    word: string;
    zh: string | null;
  } | null>(null);

  const [mochiOpen, setMochiOpen] = useState(false);
  const [mochiChineseInput, setMochiChineseInput] = useState('');
  const [mochiWhisper, setMochiWhisper] = useState<MochiWhisperResult | null>(null);
  const [mochiRevealFull, setMochiRevealFull] = useState(true);

  const sttRef = useRef<SttSession | null>(null);
  const turnTimerRef = useRef<number | null>(null);
  const autoListenTimerRef = useRef<number | null>(null);
  const liveTextRef = useRef('');
  const turnSubmittedRef = useRef(false);
  const lastSpokenMsgIdRef = useRef<string | null>(null);
  const silentRetryCountRef = useRef(0);

  const onNpcSpeakingChangeRef = useRef(onNpcSpeakingChange);
  onNpcSpeakingChangeRef.current = onNpcSpeakingChange;
  const onNpcAudioStartRef = useRef(onNpcAudioStart);
  onNpcAudioStartRef.current = onNpcAudioStart;
  const [audioActuallyPlaying, setAudioActuallyPlaying] = useState(false);
  const onMochiReactRef = useRef(onMochiReact);
  onMochiReactRef.current = onMochiReact;
  const onMochiWhisperActiveChangeRef = useRef(onMochiWhisperActiveChange);
  onMochiWhisperActiveChangeRef.current = onMochiWhisperActiveChange;

  useEffect(() => {
    onMochiWhisperActiveChangeRef.current?.(Boolean(mochiOpen || mochiWhisper));
  }, [mochiOpen, mochiWhisper]);

  const latestRef = useRef({
    autoMic,
    isSending,
    usedHelpThisTurn,
    mochiOpen,
    priorSkillAssists,
    difficulty: apiConfig.difficulty,
    npcName,
    contextDesc,
    hint,
    apiConfig,
    onSendUserText,
  });
  latestRef.current = {
    autoMic,
    isSending,
    usedHelpThisTurn,
    mochiOpen,
    priorSkillAssists,
    difficulty: apiConfig.difficulty,
    npcName,
    contextDesc,
    hint,
    apiConfig,
    onSendUserText,
  };

  const latestNpcMsg = [...messages].reverse().find((m) => m.sender === 'npc') ?? null;
  const latestUserMsg = [...messages].reverse().find((m) => m.sender === 'user') ?? null;
  const latestNpcEnRef = useRef(latestNpcMsg?.textEn || '');
  latestNpcEnRef.current = latestNpcMsg?.textEn || '';

  const clearTimers = useCallback(() => {
    if (turnTimerRef.current !== null) {
      window.clearTimeout(turnTimerRef.current);
      turnTimerRef.current = null;
    }
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
  }, []);

  const stopAnyMic = useCallback(() => {
    clearTimers();
    sttRef.current?.abort();
    sttRef.current = null;
    setLiveText('');
    liveTextRef.current = '';
    setTurnEval(null);
  }, [clearTimers]);

  useEffect(() => {
    if (isSending) {
      stopAnyMic();
      setPhase('waiting_ai');
    } else if (phase === 'waiting_ai') {
      setPhase('idle');
    }
  }, [isSending, phase, stopAnyMic]);

  const submitEnglishToNpc = useCallback(
    (raw: string) => {
      const clean = raw.trim();
      if (!clean || latestRef.current.isSending) return;
      if (turnSubmittedRef.current) return;
      turnSubmittedRef.current = true;

      stopAnyMic();
      setInputText('');
      setVoiceError(null);
      setMochiOpen(false);
      setMochiWhisper(null);
      const helped = latestRef.current.usedHelpThisTurn;
      setUsedHelpThisTurn(false);
      setPhase('waiting_ai');
      latestRef.current.onSendUserText(clean, helped);
    },
    [stopAnyMic]
  );

  const startEnglishMic = useCallback(
    (isAutoRetry = false) => {
      if (latestRef.current.isSending || latestRef.current.mochiOpen) return;
      if (!isSttSupported()) {
        setVoiceError('Browser does not support voice — please type below.');
        return;
      }
      clearTimers();
      stopSpeaking();
      onNpcSpeakingChangeRef.current(false);
      sttRef.current?.abort();

      turnSubmittedRef.current = false;
      if (!isAutoRetry) {
        silentRetryCountRef.current = 0;
        setVoiceError(null);
      }
      setLiveText('');
      liveTextRef.current = '';
      setTurnEval(null);
      setPhase('listening_en');

      let hadNoSpeech = false;

      const session = startEnglishRecognition(
        {
          onInterim: (fullText) => {
            if (turnSubmittedRef.current) return;
            silentRetryCountRef.current = 0;
            liveTextRef.current = fullText;
            setLiveText(fullText);
            const ev = evaluateTurnEnd(fullText, latestRef.current.difficulty);
            setTurnEval(ev);
            if (turnTimerRef.current !== null) {
              window.clearTimeout(turnTimerRef.current);
            }
            turnTimerRef.current = window.setTimeout(() => {
              turnTimerRef.current = null;
              if (turnSubmittedRef.current) return;
              const finalStr = (
                sttRef.current?.getLatestText() || liveTextRef.current
              ).trim();
              if (finalStr) submitEnglishToNpc(finalStr);
            }, ev.waitMs);
          },
          onFinal: (finalText) => {
            if (turnSubmittedRef.current || !finalText.trim()) return;
            liveTextRef.current = finalText;
            submitEnglishToNpc(finalText);
          },
          onError: (code, msg) => {
            if (code === 'no-speech') {
              hadNoSpeech = true;
            } else {
              setVoiceError(msg);
            }
          },
          onEnd: (hadText) => {
            sttRef.current = null;
            if (turnSubmittedRef.current) return;
            setPhase('idle');
            if (
              !hadText &&
              hadNoSpeech &&
              latestRef.current.autoMic &&
              !latestRef.current.isSending &&
              !latestRef.current.mochiOpen &&
              silentRetryCountRef.current < 4
            ) {
              silentRetryCountRef.current += 1;
              autoListenTimerRef.current = window.setTimeout(() => {
                startEnglishMic(true);
              }, 350);
            }
          },
        },
        { continuous: true, lang: 'en-US' }
      );
      sttRef.current = session;
    },
    [clearTimers, submitEnglishToNpc]
  );

  const queryMochi = useCallback(
    async (chineseQuery: string) => {
      stopAnyMic();
      stopSpeaking();
      setUsedHelpThisTurn(true);
      setPhase('waiting_mochi');
      playCatMeow();
      onMochiReactRef.current?.();

      try {
        const res = await askMochiBuddy({
          config: latestRef.current.apiConfig,
          userChineseQuery: chineseQuery,
          npcName: latestRef.current.npcName,
          lastNpcLineEn: latestNpcEnRef.current,
          contextDesc: latestRef.current.contextDesc,
          fallbackHint: latestRef.current.hint,
        });
        setMochiWhisper(res);
        const shouldShowFullDirectly = latestRef.current.priorSkillAssists === 0;
        setMochiRevealFull(shouldShowFullDirectly);
        setPhase('idle');

        if (shouldShowFullDirectly) {
          speakMochiChinese(res.mochi_zh, {
            onEnd: () => {
              speakEnglish(
                res.suggested_en,
                0.88,
                {
                  onEnd: () => {
                    if (latestRef.current.autoMic && !latestRef.current.isSending) {
                      setMochiOpen(false);
                      autoListenTimerRef.current = window.setTimeout(() => {
                        startEnglishMic(false);
                      }, 260);
                    }
                  },
                },
                'mochi_en'
              );
            },
          });
        } else {
          speakMochiChinese('喵~ 老板记得上次那句吗？先看关键词自己拼拼看！');
        }
      } catch {
        setMochiWhisper({
          mochi_zh: `喵~ 老板，直接这样跟 ${latestRef.current.npcName} 说：`,
          suggested_en: latestRef.current.hint.fullEn,
          keywords: latestRef.current.hint.keywords,
          cloze_en: latestRef.current.hint.clozeEn,
        });
        setMochiRevealFull(true);
        setPhase('idle');
      }
    },
    [startEnglishMic, stopAnyMic]
  );

  const startMochiChineseMic = useCallback(() => {
    stopAnyMic();
    stopSpeaking();
    onNpcSpeakingChangeRef.current(false);
    setMochiOpen(true);
    setMochiChineseInput('');
    setVoiceError(null);
    playCatMeow();
    onMochiReactRef.current?.();

    if (!isSttSupported()) return;

    turnSubmittedRef.current = false;
    setPhase('listening_mochi_zh');
    let zhTimer: number | null = null;

    const session = startEnglishRecognition(
      {
        onInterim: (zhText) => {
          if (turnSubmittedRef.current) return;
          setMochiChineseInput(zhText);
          if (zhTimer !== null) window.clearTimeout(zhTimer);
          zhTimer = window.setTimeout(() => {
            if (turnSubmittedRef.current) return;
            turnSubmittedRef.current = true;
            session?.abort();
            queryMochi(zhText);
          }, 1450);
        },
        onFinal: (zhText) => {
          if (turnSubmittedRef.current || !zhText.trim()) return;
          turnSubmittedRef.current = true;
          if (zhTimer !== null) window.clearTimeout(zhTimer);
          queryMochi(zhText);
        },
        onError: () => {
          if (zhTimer !== null) window.clearTimeout(zhTimer);
          setPhase('idle');
        },
        onEnd: () => {
          sttRef.current = null;
          if (!turnSubmittedRef.current) setPhase('idle');
        },
      },
      { continuous: true, lang: 'zh-CN' }
    );
    sttRef.current = session;
  }, [queryMochi, stopAnyMic]);

  const speakNpc = useCallback(
    (textEn: string, rateOverride?: number, openMicAfter = false) => {
      if (!textEn.trim()) return;
      stopAnyMic();
      setShowSubtitle(!apiConfig.delayedSubtitles || Boolean(rateOverride));
      setAudioActuallyPlaying(false);
      setPhase('npc_speaking');
      // 关键同步修复：在音频真正开始播放（onStart）之前，绝不提前张嘴或做挥手动作！
      onNpcSpeakingChangeRef.current(false);

      speakEnglish(
        textEn,
        rateOverride ?? apiConfig.speechRate,
        {
          onStart: () => {
            setAudioActuallyPlaying(true);
            onNpcSpeakingChangeRef.current(true);
            onNpcAudioStartRef.current?.();
          },
          onEnd: () => {
            setAudioActuallyPlaying(false);
            onNpcSpeakingChangeRef.current(false);
            setShowSubtitle(true);
            setPhase('idle');
            if (
              openMicAfter &&
              latestRef.current.autoMic &&
              !latestRef.current.isSending &&
              !latestRef.current.mochiOpen
            ) {
              autoListenTimerRef.current = window.setTimeout(() => {
                startEnglishMic(false);
              }, 300);
            }
          },
        },
        voiceProfile
      );
    },
    [apiConfig.delayedSubtitles, apiConfig.speechRate, startEnglishMic, stopAnyMic, voiceProfile]
  );

  useEffect(() => {
    if (!latestNpcMsg) return;
    if (lastSpokenMsgIdRef.current === latestNpcMsg.id) return;
    lastSpokenMsgIdRef.current = latestNpcMsg.id;
    turnSubmittedRef.current = false;

    if (apiConfig.autoSpeak) {
      speakNpc(latestNpcMsg.textEn, undefined, true);
    } else {
      setShowSubtitle(true);
      if (latestRef.current.autoMic && !latestRef.current.mochiOpen) {
        autoListenTimerRef.current = window.setTimeout(() => {
          startEnglishMic(false);
        }, 300);
      }
    }
  }, [latestNpcMsg, apiConfig.autoSpeak, speakNpc, startEnglishMic]);

  useEffect(() => {
    return () => {
      clearTimers();
      sttRef.current?.abort();
      stopSpeaking();
      onNpcSpeakingChangeRef.current(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isListeningEn = phase === 'listening_en';
  const isListeningZh = phase === 'listening_mochi_zh';
  const isWaitingMochi = phase === 'waiting_mochi';

  const handleEnMicClick = () => {
    setMochiOpen(false);
    if (isListeningEn) {
      const text = (sttRef.current?.getLatestText() || liveTextRef.current).trim();
      if (text) submitEnglishToNpc(text);
      else {
        stopAnyMic();
        setPhase('idle');
      }
      return;
    }
    startEnglishMic(false);
  };

  // Compute safe screen positions for floating game speech bubbles (matching Image #2's two green boxes!)
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 760;

  // Right bubble: beside the NPC (guaranteed never to clip off the right screen edge!)
  const npcBubbleW = Math.min(vw * 0.44, 335);
  const npcMaxLeft = Math.max(16, vw - npcBubbleW - 16);
  const npcMinLeft = Math.min(Math.max(vw * 0.46, 180), npcMaxLeft);
  const npcBubbleLeft = anchors?.npc.visible
    ? clamp(anchors.npc.x + 32, npcMinLeft, npcMaxLeft)
    : npcMaxLeft;
  const npcBubbleTop = anchors?.npc.visible
    ? clamp(anchors.npc.y - 36, 126, Math.max(130, vh - 255))
    : Math.max(vh * 0.34, 150);

  // Left bubble: beside Player Boss (shows live voice or latest spoken line!)
  const playerBubbleW = Math.min(vw * 0.4, 285);
  const playerMaxLeft = Math.max(16, Math.min(vw * 0.38, vw - playerBubbleW - 16));
  const playerBubbleLeft = anchors?.player.visible
    ? clamp(anchors.player.x - playerBubbleW - 16, 16, playerMaxLeft)
    : 16;
  const playerBubbleTop = anchors?.player.visible
    ? clamp(anchors.player.y - 60, 126, Math.max(130, vh - 260))
    : Math.max(vh * 0.28, 145);

  // Top-center / beside Mochi: cute cat whisper bubble!
  const mochiMaxLeft = Math.max(16, vw - 350);
  const mochiBubbleLeft = anchors?.mochi.visible
    ? clamp(anchors.mochi.x - 165, 16, mochiMaxLeft)
    : Math.max(16, vw / 2 - 165);
  const mochiBubbleTop = anchors?.mochi.visible
    ? clamp(anchors.mochi.y - 165, 96, Math.max(100, vh - 310))
    : 120;

  return (
    <>
      {/* ==================== 1. NPC 浮空游戏对话气泡（右侧 · 动森奶油气泡！） ==================== */}
      {latestNpcMsg && (
        <div
          style={{ left: `${npcBubbleLeft}px`, top: `${npcBubbleTop}px` }}
          className="pointer-events-auto fixed z-30 w-[min(44vw,335px)] transition-all duration-150"
        >
          {/* Animal-Crossing Style Name Pill sticking cleanly on top-left */}
          <div className="mb-[-10px] ml-3 inline-flex items-center gap-1.5 rounded-full border-2 border-amber-300 bg-amber-400 px-3 py-0.5 text-[11px] font-black text-slate-950 shadow-md relative z-10">
            <span>{npcName}</span>
            <span className="font-semibold opacity-80">· {npcBadgeEn}</span>
            {retryingSkillLabel && (
              <span className="rounded bg-white/70 px-1 text-[9px]">🔄</span>
            )}
          </div>

          <div className="relative rounded-3xl border-2 border-amber-300/90 bg-amber-50/96 px-4 pt-4 pb-3 text-slate-900 shadow-2xl backdrop-blur-md">
            {/* Speech bubble pointer pointing left toward NPC */}
            <div className="absolute -left-2.5 top-8 h-4 w-4 rotate-45 border-l-2 border-b-2 border-amber-300/90 bg-amber-50/96" />

            {isSending ? (
              <div className="flex items-center gap-2 py-1 text-xs font-bold text-amber-700">
                <Loader2 className="h-4 w-4 animate-spin" />
                {npcName} is replying...
              </div>
            ) : !showSubtitle ? (
              <button
                onClick={() => setShowSubtitle(true)}
                className="flex items-center gap-1.5 text-xs font-bold text-amber-800 hover:underline"
              >
                {phase === 'npc_speaking' && !audioActuallyPlaying ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-600" />
                    <span>{npcName} is about to speak...</span>
                  </>
                ) : (
                  <span>🎧 Listening to {npcName}... (Tap to read)</span>
                )}
              </button>
            ) : (
              <>
                <div className="flex flex-wrap gap-x-1 text-[14px] font-bold leading-snug text-slate-900">
                  {latestNpcMsg.textEn.split(/\s+/).map((token, idx) => (
                    <button
                      key={`${latestNpcMsg.id}-w-${idx}`}
                      type="button"
                      onClick={() => {
                        const found = lookupWordZh(token);
                        if (!found.clean) return;
                        setLookedUpWord({ word: found.clean, zh: found.zh });
                        speakEnglish(found.clean, 0.85, undefined, voiceProfile);
                      }}
                      title="点词查义 + 发音"
                      className="rounded px-0.5 transition hover:bg-amber-200 hover:text-amber-950 underline decoration-dotted decoration-amber-400 underline-offset-2"
                    >
                      {token}
                    </button>
                  ))}
                </div>
                {bilingual && latestNpcMsg.textZh && (
                  <div className="mt-1 text-[11px] font-medium text-slate-600">
                    {latestNpcMsg.textZh}
                  </div>
                )}
              </>
            )}

            {/* Inline Audio Replay buttons */}
            <div className="mt-2 flex items-center justify-end gap-1.5">
              <button
                onClick={() => speakNpc(latestNpcMsg.textEn, 0.72, false)}
                title="0.7x 慢速重听"
                className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[11px] font-bold text-amber-900 hover:bg-amber-300"
              >
                🐢 Slow
              </button>
              <button
                onClick={() => speakNpc(latestNpcMsg.textEn, undefined, false)}
                title="重听"
                className="flex items-center gap-1 rounded-full bg-amber-400/90 px-2.5 py-0.5 text-[11px] font-black text-slate-950 hover:bg-amber-400"
              >
                <Volume2 className="h-3 w-3" /> Hear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 2. 主角小老板浮空发言气泡（左侧 · 对应图 2 左绿框！） ==================== */}
      {(isListeningEn || latestUserMsg) && (
        <div
          style={{ left: `${playerBubbleLeft}px`, top: `${playerBubbleTop}px` }}
          className="pointer-events-auto fixed z-30 w-[min(40vw,285px)] transition-all duration-150"
        >
          <div className="mb-[-10px] ml-3 inline-flex items-center gap-1 rounded-full border-2 border-emerald-400 bg-emerald-500 px-2.5 py-0.5 text-[10px] font-black text-slate-950 shadow relative z-10">
            {isListeningEn ? (
              <>
                <span className="h-2 w-2 rounded-full bg-white animate-ping" />
                <span>You · Speaking</span>
              </>
            ) : (
              <span>☕ You (Boss)</span>
            )}
          </div>

          <div className="relative rounded-3xl border-2 border-emerald-400/90 bg-emerald-50/95 px-3.5 pt-3.5 pb-2.5 text-slate-900 shadow-xl backdrop-blur-md">
            {/* Pointer toward Boss on right */}
            <div className="absolute -right-2 top-7 h-3.5 w-3.5 rotate-45 border-r-2 border-t-2 border-emerald-400/90 bg-emerald-50/95" />

            {isListeningEn ? (
              <div>
                <div className="text-xs font-bold text-emerald-950">
                  {liveText ||
                    (bilingual ? '请直接开口说英文...' : 'Speak English now...')}
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] font-semibold text-emerald-700">
                  <span>
                    {turnEval
                      ? turnEval.isIncomplete
                        ? 'Take your time...'
                        : 'Sending soon...'
                      : '🎙️ Mic ON'}
                  </span>
                  {liveText.trim() && (
                    <button
                      onClick={() => submitEnglishToNpc(liveText)}
                      className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-black text-slate-950"
                    >
                      Send
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-xs font-bold text-slate-800">
                &ldquo;{latestUserMsg?.textEn}&rdquo;
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== 3. 胖橘猫 Mochi 头顶悄悄话气泡 ==================== */}
      {(mochiOpen || mochiWhisper) && (
        <div
          style={{ left: `${mochiBubbleLeft}px`, top: `${mochiBubbleTop}px` }}
          className="pointer-events-auto fixed z-40 w-[min(90vw,335px)] transition-all duration-150"
        >
          <div className="mb-[-10px] ml-3 inline-flex items-center gap-1 rounded-full border-2 border-orange-300 bg-orange-400 px-3 py-0.5 text-[11px] font-black text-slate-950 shadow relative z-10">
            🐱 Mochi 悄悄话
          </div>

          <div className="relative rounded-3xl border-2 border-orange-300 bg-orange-50/97 px-3.5 pt-4 pb-3 text-slate-900 shadow-2xl backdrop-blur-md">
            <button
              onClick={() => {
                setMochiOpen(false);
                setMochiWhisper(null);
                if (isListeningZh) {
                  stopAnyMic();
                  setPhase('idle');
                }
              }}
              className="absolute right-2.5 top-2.5 rounded-full p-1 text-orange-700 hover:bg-orange-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>

            {mochiOpen && (
              <div className="mt-1 flex items-center gap-1.5">
                <button
                  onClick={startMochiChineseMic}
                  className={`shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-black transition ${
                    isListeningZh
                      ? 'bg-rose-500 text-white animate-pulse'
                      : 'bg-orange-400 text-slate-950 hover:bg-orange-300'
                  }`}
                >
                  {isListeningZh ? '🎙️ 听中文中...' : '🎙️ 说中文'}
                </button>
                <input
                  value={mochiChineseInput}
                  onChange={(e) => setMochiChineseInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') queryMochi(mochiChineseInput);
                  }}
                  placeholder="说或打中文问猫怎么回..."
                  className="min-w-0 flex-1 rounded-xl border border-orange-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none"
                />
                <button
                  onClick={() => queryMochi(mochiChineseInput || '教我怎么回这句')}
                  disabled={isWaitingMochi}
                  className="shrink-0 rounded-xl bg-amber-400 px-2.5 py-1.5 text-[11px] font-black text-slate-950"
                >
                  {isWaitingMochi ? '...' : '问猫'}
                </button>
              </div>
            )}

            {mochiWhisper && (
              <div className="mt-2 rounded-2xl bg-white/90 border border-orange-200 p-2.5">
                <div className="text-[11px] font-bold text-orange-700">
                  {mochiWhisper.mochi_zh}
                </div>

                {!mochiRevealFull ? (
                  <div className="mt-1.5">
                    <div className="text-xs font-bold text-slate-800">
                      {mochiWhisper.cloze_en}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1">
                        {mochiWhisper.keywords.map((kw) => (
                          <span
                            key={kw}
                            className="rounded-md bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-800"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                      <button
                        onClick={() => {
                          setMochiRevealFull(true);
                          speakEnglish(mochiWhisper.suggested_en, 0.88, undefined, 'mochi_en');
                        }}
                        className="shrink-0 rounded-lg bg-orange-400 px-2 py-1 text-[10px] font-black text-slate-950"
                      >
                        念整句 →
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-1.5">
                    <div className="text-sm font-black text-emerald-700">
                      &ldquo;{mochiWhisper.suggested_en}&rdquo;
                    </div>
                    <div className="mt-2 flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setMochiOpen(false);
                          speakEnglish(
                            mochiWhisper.suggested_en,
                            0.88,
                            { onEnd: () => startEnglishMic(false) },
                            'mochi_en'
                          );
                        }}
                        className="rounded-xl bg-emerald-500 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-emerald-400"
                      >
                        🔊 听完对 {npcName} 说
                      </button>
                      <button
                        onClick={() => setInputText(mochiWhisper.suggested_en)}
                        className="rounded-xl bg-slate-200 px-2 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-300"
                      >
                        填入
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== 4. 底部超薄悬浮操作胶囊（告别大黑盒子！） ==================== */}
      <div className="pointer-events-auto fixed bottom-3 left-1/2 z-30 w-[min(94vw,660px)] -translate-x-1/2 flex flex-col gap-1.5">
        {/* Contextual Action Pill (Ben's Pay Cart / Customer Go Craft!) */}
        {actionBanner && <div>{actionBanner}</div>}

        {/* Word Lookup Tooltip / Gentle Tip */}
        {lookedUpWord && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/60 bg-slate-900/90 px-3.5 py-1.5 text-xs text-white backdrop-blur-md shadow-xl">
            <div className="flex items-center gap-2">
              <span className="font-black text-amber-300">📖 {lookedUpWord.word}</span>
              <span>{lookedUpWord.zh ?? '常用词（点击右侧重听）'}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() =>
                  speakEnglish(lookedUpWord.word, 0.85, undefined, voiceProfile)
                }
                className="rounded-lg bg-white/10 p-1 hover:bg-white/20"
              >
                <Volume2 className="h-3.5 w-3.5 text-amber-300" />
              </button>
              <button
                onClick={() => setLookedUpWord(null)}
                className="text-slate-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {gentleTip && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/35 bg-slate-900/86 px-3.5 py-1.5 text-[11px] text-emerald-200 backdrop-blur-md shadow-lg">
            <div>
              <span className="font-bold">✨ Tip: </span>
              <span className="text-white">{gentleTip.en}</span>
              {bilingual && gentleTip.zh && (
                <span className="ml-1.5 text-emerald-300/85">({gentleTip.zh})</span>
              )}
            </div>
            {onDismissTip && (
              <button onClick={onDismissTip} className="text-slate-400 hover:text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {voiceError && (
          <div className="flex items-center justify-between rounded-2xl border border-rose-400/40 bg-slate-900/90 px-3 py-1.5 text-[11px] text-rose-200 backdrop-blur-md">
            <span>🎙️ {voiceError}</span>
            <button onClick={() => setVoiceError(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Slim Single-Row Voice & Mochi Dock */}
        <div className="flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-900/82 p-1.5 backdrop-blur-md shadow-2xl">
          <button
            onClick={handleEnMicClick}
            disabled={isSending}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black transition disabled:opacity-40 ${
              isListeningEn
                ? 'bg-rose-500 text-white animate-pulse'
                : 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
            }`}
          >
            {isListeningEn ? (
              <>
                <MicOff className="h-4 w-4" /> Stop
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" /> Speak
              </>
            )}
          </button>

          <input
            value={isListeningEn ? liveText : inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                turnSubmittedRef.current = false;
                submitEnglishToNpc(inputText);
              }
            }}
            placeholder={
              isListeningEn
                ? 'Listening (EN)...'
                : bilingual
                ? `说英文回复 ${npcName}（卡壳点右侧问猫）`
                : `Reply to ${npcName}...`
            }
            className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-xs text-white placeholder-slate-400 outline-none"
          />

          <button
            onClick={() => {
              turnSubmittedRef.current = false;
              submitEnglishToNpc(inputText);
            }}
            disabled={isSending || !inputText.trim()}
            className="shrink-0 rounded-full bg-white/15 p-2 text-white hover:bg-white/25 disabled:opacity-35"
          >
            {isSending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            onClick={() => {
              if (mochiOpen) {
                setMochiOpen(false);
                if (isListeningZh) {
                  stopAnyMic();
                  setPhase('idle');
                }
              } else {
                startMochiChineseMic();
              }
            }}
            title="中文悄悄问店猫 Mochi"
            className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-xs font-black transition ${
              mochiOpen || isListeningZh
                ? 'bg-orange-400 text-slate-950 shadow'
                : 'bg-orange-500/25 text-orange-200 border border-orange-400/40 hover:bg-orange-500/35'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            🐱 问Mochi
          </button>

          <button
            onClick={() => {
              setAutoMic((prev) => {
                const next = !prev;
                if (next && phase === 'idle' && !mochiOpen) {
                  window.setTimeout(() => startEnglishMic(false), 80);
                } else if (!next && isListeningEn) {
                  stopAnyMic();
                  setPhase('idle');
                }
                return next;
              });
            }}
            title={autoMic ? 'Auto Mic ON' : 'Auto Mic OFF'}
            className={`hidden sm:flex shrink-0 items-center rounded-full p-2 transition ${
              autoMic
                ? 'bg-emerald-500/25 text-emerald-300'
                : 'bg-white/10 text-slate-400'
            }`}
          >
            <Headphones className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => {
              stopAnyMic();
              stopSpeaking();
              onClose();
            }}
            title="关闭对话"
            className="shrink-0 rounded-full bg-white/10 p-2 text-slate-300 hover:bg-white/20 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </>
  );
};
