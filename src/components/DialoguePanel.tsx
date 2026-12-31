import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Edit3,
  Eye,
  FileText,
  Headphones,
  HelpCircle,
  Languages,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2,
  X,
} from 'lucide-react';
import {
  ApiConfig,
  ChatMessage,
  ChineseHelpResponse,
  CounterProp,
  LearningStage,
  NpcScenario,
} from '../types';
import { requestChineseHelp } from '../services/llm';
import { ScreenAnchorPos } from '../scene/TownScene';
import {
  isSttSupported,
  speakEnglish,
  startEnglishRecognition,
  stopSpeaking,
  SttSession,
} from '../services/speech';
import { evaluateTurnEnd, TurnEvaluation } from '../services/turnDetector';

interface DialoguePanelProps {
  scenario: NpcScenario;
  messages: ChatMessage[];
  currentStepIndex: number;
  usedSkillIds: string[];
  pointedProp: CounterProp | null;
  vibePercent: number;
  comboCount: number;
  masteredStage: number;
  posAnchor: ScreenAnchorPos | null;
  loading: boolean;
  errorText: string | null;
  apiConfig: ApiConfig;
  isCompleted: boolean;
  walletBalance: number;
  onPointProp: (prop: CounterProp | null) => void;
  onNpcSpeakingChange: (speaking: boolean) => void;
  onChangeStage: (stage: LearningStage) => void;
  onToggleHandsFree: () => void;
  onToggleDelayedSubtitles: () => void;
  onSendUserText: (
    text: string,
    options?: { hesitatedMidSentence?: boolean }
  ) => void;
  onPayOrder: (itemName: string, price: number) => void;
  onOpenDebrief: () => void;
  onOpenPrepBrief: () => void;
  onResetConversation: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

const STAGE_META: { id: LearningStage; icon: string; label: string; desc: string }[] = [
  { id: 1, icon: '🎬', label: '1.剧本跟演', desc: '只看1句标准台词，听完跟演0压力' },
  { id: 2, icon: '🧩', label: '2.挖空复述', desc: '挖掉2个核心词，回忆并亲口说出' },
  { id: 3, icon: '🔥', label: '3.脱稿实战', desc: '无台词自由发挥，检验真实水平' },
];

/** 把 "Let's do [calendar] [later], not Friday." 拆成文本与可点击偷看的挖空段 */
function parseClozeSegments(
  template: string
): { type: 'text' | 'blank'; value: string; blankIdx?: number }[] {
  const regex = /\[([^\]]+)\]/g;
  const segments: { type: 'text' | 'blank'; value: string; blankIdx?: number }[] = [];
  let lastIdx = 0;
  let blankCount = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(template)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ type: 'text', value: template.slice(lastIdx, match.index) });
    }
    segments.push({ type: 'blank', value: match[1], blankIdx: blankCount++ });
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < template.length) {
    segments.push({ type: 'text', value: template.slice(lastIdx) });
  }
  return segments;
}

/** 若场景步骤未单独写 clozeTemplate，自动挖掉后半句 2 个实词生成挖空题 */
function autoBuildCloze(sentence: string): string {
  const words = sentence.split(' ');
  if (words.length <= 3) return sentence;
  let replaced = 0;
  return words
    .map((w, idx) => {
      const clean = w.replace(/[^a-zA-Z0-9'-]/g, '');
      const punct = w.slice(clean.length);
      if (idx >= 2 && clean.length >= 4 && replaced < 2) {
        replaced++;
        return `[${clean}]${punct}`;
      }
      return w;
    })
    .join(' ');
}

export const DialoguePanel: React.FC<DialoguePanelProps> = ({
  scenario,
  messages,
  currentStepIndex,
  pointedProp,
  comboCount,
  masteredStage,
  posAnchor,
  loading,
  errorText,
  apiConfig,
  isCompleted,
  onPointProp,
  onNpcSpeakingChange,
  onChangeStage,
  onToggleHandsFree,
  onToggleDelayedSubtitles,
  onSendUserText,
  onPayOrder,
  onOpenDebrief,
  onResetConversation,
  onOpenSettings,
  onClose,
}) => {
  const stage = apiConfig.learningStage;
  const handsFree = apiConfig.handsFreeVoice;

  const [manualShowZh, setManualShowZh] = useState(false);
  const [peekSubtitles, setPeekSubtitles] = useState(false);
  const [subtitleRevealed, setSubtitleRevealed] = useState(true);
  const [echoPhrase, setEchoPhrase] = useState<string | null>(null);
  const [revealedBlanks, setRevealedBlanks] = useState<number[]>([]);
  const [showBriefDrawer, setShowBriefDrawer] = useState(false);

  const [inputText, setInputText] = useState('');
  const [npcSpeaking, setNpcSpeaking] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [liveText, setLiveText] = useState('');
  const [turnEval, setTurnEval] = useState<TurnEvaluation | null>(null);
  const [turnCountdownKey, setTurnCountdownKey] = useState(0);
  const [wasHesitationRescue, setWasHesitationRescue] = useState(false);

  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [idleHint, setIdleHint] = useState<string | null>(null);

  const turnTimerRef = useRef<number | null>(null);
  const autoListenTimerRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const silentRetriesRef = useRef(0);
  const lastSpokenMsgIdRef = useRef<string | null>(null);
  const liveTextRef = useRef('');

  // 中文急救抽屉
  const [showRescue, setShowRescue] = useState(false);
  const [rescueQuery, setRescueQuery] = useState('');
  const [rescueLoading, setRescueLoading] = useState(false);
  const [rescueResult, setRescueResult] = useState<ChineseHelpResponse | null>(null);
  const [rescueError, setRescueError] = useState<string | null>(null);

  const sttSessionRef = useRef<SttSession | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const stateRef = useRef({
    handsFree,
    difficulty: apiConfig.difficulty,
    stage,
    loading,
    isCompleted,
    showRescue,
    onSendUserText,
  });
  stateRef.current = {
    handsFree,
    difficulty: apiConfig.difficulty,
    stage,
    loading,
    isCompleted,
    showRescue,
    onSendUserText,
  };

  const latestNpcMsg = [...messages].reverse().find((m) => m.sender === 'npc');
  const userTurnCount = messages.filter((m) => m.sender === 'user').length;
  const activeStep =
    scenario.steps[Math.min(currentStepIndex, scenario.steps.length - 1)];

  // 当前步的「唯一聚焦台词」（Stage 1）和「挖空模板」（Stage 2）
  const focusScriptEn =
    activeStep.scriptEn ||
    latestNpcMsg?.hints?.[0] ||
    activeStep.sampleSentences[0] ||
    'Sounds good, thanks!';
  const focusScriptZh = activeStep.scriptZh || activeStep.goalZh;
  const focusClozeTemplate =
    activeStep.clozeTemplate || autoBuildCloze(focusScriptEn);
  const clozeSegments = parseClozeSegments(focusClozeTemplate);

  const clearTimers = useCallback(() => {
    if (turnTimerRef.current !== null) {
      window.clearTimeout(turnTimerRef.current);
      turnTimerRef.current = null;
    }
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  }, []);

  const stopMic = useCallback(() => {
    if (turnTimerRef.current !== null) {
      window.clearTimeout(turnTimerRef.current);
      turnTimerRef.current = null;
    }
    sttSessionRef.current?.abort();
    sttSessionRef.current = null;
    setIsRecording(false);
    setLiveText('');
    liveTextRef.current = '';
    setTurnEval(null);
  }, []);

  const commitCurrentSpeech = useCallback(
    (forceImmediate = false) => {
      const text = (sttSessionRef.current?.getLatestText() || liveTextRef.current).trim();
      clearTimers();
      sttSessionRef.current?.abort();
      sttSessionRef.current = null;
      setIsRecording(false);
      setLiveText('');
      liveTextRef.current = '';
      setTurnEval(null);

      if (!text) return;

      if (stateRef.current.handsFree) {
        const evalNow = evaluateTurnEnd(text, stateRef.current.difficulty);
        const hesitated = !forceImmediate && evalNow.isIncomplete;
        setWasHesitationRescue(hesitated);
        stateRef.current.onSendUserText(text, { hesitatedMidSentence: hesitated });
      } else {
        setInputText(text);
        window.setTimeout(() => inputRef.current?.focus(), 40);
      }
    },
    [clearTimers]
  );

  const beginListening = useCallback(
    (isAuto = false) => {
      if (stateRef.current.loading || stateRef.current.isCompleted) return;
      if (isAuto && stateRef.current.showRescue) return;
      if (!isSttSupported()) return;

      clearTimers();
      stopSpeaking();
      setNpcSpeaking(false);
      sttSessionRef.current?.abort();
      setVoiceError(null);
      setIdleHint(null);
      setWasHesitationRescue(false);
      setLiveText('');
      liveTextRef.current = '';
      setTurnEval(null);
      setIsRecording(true);

      let hadNoSpeech = false;

      const session = startEnglishRecognition(
        {
          onInterim: (fullText) => {
            silentRetriesRef.current = 0;
            liveTextRef.current = fullText;
            setLiveText(fullText);

            const evaluation = evaluateTurnEnd(fullText, stateRef.current.difficulty);
            setTurnEval(evaluation);
            setTurnCountdownKey((k) => k + 1);

            if (turnTimerRef.current !== null) {
              window.clearTimeout(turnTimerRef.current);
            }
            if (stateRef.current.handsFree) {
              turnTimerRef.current = window.setTimeout(() => {
                turnTimerRef.current = null;
                commitCurrentSpeech(false);
              }, evaluation.waitMs);
            }
          },
          onFinal: (finalText) => {
            if (!finalText.trim()) return;
            liveTextRef.current = finalText;
            commitCurrentSpeech(false);
          },
          onError: (code, msg) => {
            if (code === 'no-speech') {
              hadNoSpeech = true;
            } else {
              setVoiceError(msg);
            }
          },
          onEnd: (hadText) => {
            setIsRecording(false);
            sttSessionRef.current = null;

            if (
              !hadText &&
              hadNoSpeech &&
              stateRef.current.handsFree &&
              !stateRef.current.loading &&
              !stateRef.current.isCompleted &&
              !stateRef.current.showRescue
            ) {
              if (silentRetriesRef.current < 1) {
                silentRetriesRef.current += 1;
                autoListenTimerRef.current = window.setTimeout(() => {
                  beginListening(true);
                }, 280);
              } else {
                silentRetriesRef.current = 0;
                setIdleHint('想好怎么说了？点「开口说」或按空格键继续');
              }
            }
          },
        },
        { continuous: true }
      );

      if (!session) {
        setIsRecording(false);
      } else {
        sttSessionRef.current = session;
      }
    },
    [clearTimers, commitCurrentSpeech]
  );

  // NPC 发来新消息 → 延迟字幕 + 朗读 → 自动开麦
  useEffect(() => {
    if (!latestNpcMsg || latestNpcMsg.id === lastSpokenMsgIdRef.current) return;
    lastSpokenMsgIdRef.current = latestNpcMsg.id;

    setPeekSubtitles(false);
    setRevealedBlanks([]);
    setEchoPhrase(null);
    setIdleHint(null);
    setWasHesitationRescue(false);
    silentRetriesRef.current = 0;
    clearTimers();
    stopMic();

    const shouldDelay =
      apiConfig.autoSpeak &&
      (apiConfig.delayedSubtitles || stateRef.current.stage === 3);
    setSubtitleRevealed(!shouldDelay);

    const triggerNextListen = () => {
      if (stateRef.current.stage !== 3) {
        revealTimerRef.current = window.setTimeout(() => {
          setSubtitleRevealed(true);
        }, 350);
      }
      if (
        stateRef.current.handsFree &&
        !stateRef.current.isCompleted &&
        !stateRef.current.showRescue &&
        !stateRef.current.loading
      ) {
        autoListenTimerRef.current = window.setTimeout(() => {
          beginListening(true);
        }, 420);
      }
    };

    if (apiConfig.autoSpeak) {
      setNpcSpeaking(true);
      speakEnglish(latestNpcMsg.textEn, apiConfig.speechRate, {
        onStart: () => setNpcSpeaking(true),
        onEnd: () => {
          setNpcSpeaking(false);
          triggerNextListen();
        },
      });
    } else {
      setSubtitleRevealed(true);
      triggerNextListen();
    }
  }, [
    latestNpcMsg,
    apiConfig.autoSpeak,
    apiConfig.speechRate,
    apiConfig.delayedSubtitles,
    beginListening,
    clearTimers,
    stopMic,
  ]);

  // 空格键快捷开麦 / 立即发
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return;
      }
      e.preventDefault();
      if (isRecording) {
        if (liveTextRef.current.trim()) {
          commitCurrentSpeech(true);
        } else {
          stopMic();
        }
      } else if (!loading && !isCompleted) {
        beginListening(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [beginListening, commitCurrentSpeech, isRecording, loading, isCompleted, stopMic]);

  useEffect(() => {
    onNpcSpeakingChange(npcSpeaking);
    return () => onNpcSpeakingChange(false);
  }, [npcSpeaking, onNpcSpeakingChange]);

  useEffect(() => {
    if (showRescue) {
      clearTimers();
      stopMic();
    }
  }, [showRescue, clearTimers, stopMic]);

  useEffect(() => {
    setManualShowZh(false);
    setRevealedBlanks([]);
  }, [stage, currentStepIndex]);

  useEffect(() => {
    return () => {
      clearTimers();
      stopMic();
      stopSpeaking();
    };
  }, [clearTimers, stopMic]);

  const showChineseTranslation = stage === 1 || manualShowZh;
  const isSubtitleBlurred =
    !peekSubtitles && (stage === 3 || !subtitleRevealed);

  const handleEchoLeadIn = (phrase: string) => {
    clearTimers();
    stopMic();
    setNpcSpeaking(false);
    setEchoPhrase(phrase);
    speakEnglish(phrase, 0.8, {
      onEnd: () => {
        setEchoPhrase(null);
        autoListenTimerRef.current = window.setTimeout(() => {
          beginListening(false);
        }, 240);
      },
    });
  };

  const handleMicButton = () => {
    if (isRecording) {
      if (liveTextRef.current.trim()) {
        commitCurrentSpeech(true);
      } else {
        stopMic();
      }
      return;
    }
    beginListening(false);
  };

  const handleEditLiveText = () => {
    const captured = liveTextRef.current.trim();
    clearTimers();
    stopMic();
    if (captured) {
      setInputText(captured);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  };

  const handleManualSend = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputText.trim();
    if (!cleaned || loading) return;
    clearTimers();
    stopMic();
    setInputText('');
    setWasHesitationRescue(false);
    onSendUserText(cleaned, { hesitatedMidSentence: false });
  };

  const handleRescueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescueQuery.trim() || rescueLoading) return;
    setRescueLoading(true);
    setRescueError(null);
    try {
      const res = await requestChineseHelp({
        config: apiConfig,
        scenario,
        chineseText: rescueQuery,
      });
      setRescueResult(res);
    } catch (err) {
      setRescueError(err instanceof Error ? err.message : '翻译求助失败');
    } finally {
      setRescueLoading(false);
    }
  };

  const useRescueSentence = (en: string) => {
    setInputText(en);
    setShowRescue(false);
    speakEnglish(en, apiConfig.speechRate);
    window.setTimeout(() => inputRef.current?.focus(), 80);
  };

  const showPayButton =
    !isCompleted &&
    (latestNpcMsg?.readyToPay || currentStepIndex >= scenario.steps.length - 1);
  const payItem = latestNpcMsg?.itemOrdered ?? scenario.menu[0].name;
  const payPrice = latestNpcMsg?.price ?? scenario.menu[0].price;

  return (
    <>
      {/* 极简顶部单行导航条：步骤点 + 三阶闯关切换 + 按需备忘按钮（彻底告别满屏信息轰炸！） */}
      <div className="fixed top-[72px] sm:top-4 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3 w-full max-w-2xl flex justify-center">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-slate-950/82 border border-white/15 backdrop-blur-md px-3 py-1.5 shadow-xl">
          {/* 4 步极简圆点 */}
          <div className="flex items-center gap-1 pr-1.5 border-r border-slate-700/80">
            {scenario.steps.map((st, idx) => {
              const done = isCompleted || idx < currentStepIndex;
              const active = !isCompleted && idx === currentStepIndex;
              return (
                <span
                  key={st.id}
                  title={`${idx + 1}. ${st.titleZh}`}
                  className={`h-2 rounded-full transition-all ${
                    done
                      ? 'w-2 bg-emerald-400'
                      : active
                        ? 'w-5 bg-amber-400'
                        : 'w-2 bg-slate-600'
                  }`}
                />
              );
            })}
            <span className="ml-1 text-[11px] font-bold text-slate-200">
              {Math.min(currentStepIndex + 1, scenario.steps.length)}/{scenario.steps.length}
            </span>
          </div>

          {/* 三阶闯关切换：🎬剧本跟演 → 🧩挖空复述 → 🔥脱稿实战 */}
          <div className="flex items-center gap-0.5 bg-slate-900/90 p-0.5 rounded-xl border border-slate-700/70">
            {STAGE_META.map((st) => {
              const active = stage === st.id;
              const conquered = masteredStage >= st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onChangeStage(st.id)}
                  title={st.desc}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1 ${
                    active
                      ? 'bg-emerald-500 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <span>{st.icon}</span>
                  <span className="hidden sm:inline">{st.label}</span>
                  <span className="sm:hidden">{st.id}阶</span>
                  {conquered && <span className="text-[10px] text-amber-300">★</span>}
                </button>
              );
            })}
          </div>

          {/* 按需展开场景备忘（不主动占视野！） */}
          <button
            type="button"
            onClick={() => setShowBriefDrawer((v) => !v)}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition ${
              showBriefDrawer
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-800/90 text-amber-200 hover:bg-slate-700'
            }`}
            title="查看场景背景与 3 条备忘"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>备忘</span>
          </button>

          {comboCount >= 2 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
              🔥 x{comboCount}
            </span>
          )}
        </div>
      </div>

      {/* 按需弹出的轻量「📋 场景备忘浮卡」（平时隐藏，不打扰中央 3D 舞台） */}
      {showBriefDrawer && (
        <div className="fixed right-3 top-28 z-30 w-64 rounded-2xl bg-slate-950/92 border border-amber-400/45 backdrop-blur-xl p-3.5 shadow-2xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-amber-300">
              📋 {scenario.brief.senderName}
            </span>
            <button
              onClick={() => setShowBriefDrawer(false)}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-slate-200 leading-relaxed">
            {scenario.brief.storyZh}
          </p>
          <div className="space-y-1 pt-1 border-t border-slate-800">
            {scenario.brief.checklistZh.map((item, idx) => (
              <div key={idx} className="text-[11px] text-slate-200 flex items-start gap-1.5">
                <span className="text-emerald-400 font-bold">{idx + 1}.</span>
                <span>{item}</span>
              </div>
            ))}
          </div>
          {scenario.counterProps.length > 0 && (
            <div className="pt-1 border-t border-slate-800 space-y-1">
              <div className="text-[10px] text-slate-400 font-bold">👉 快捷指物讨论：</div>
              <div className="flex flex-wrap gap-1">
                {scenario.counterProps.map((cp) => (
                  <button
                    key={cp.id}
                    type="button"
                    onClick={() => {
                      onPointProp(pointedProp?.id === cp.id ? null : cp);
                      setShowBriefDrawer(false);
                    }}
                    className={`px-2 py-0.5 rounded-full text-[10px] border ${
                      pointedProp?.id === cp.id
                        ? 'bg-emerald-500 text-slate-950 border-emerald-200 font-bold'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {cp.nameZh}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 空间化 TAP TO PAY / SIGN OFF：锚定在 3D 桌面设备正上方 */}
      {showPayButton && (
        <div
          style={
            posAnchor?.visible
              ? {
                  position: 'fixed',
                  left: `${posAnchor.x}px`,
                  top: `${posAnchor.y}px`,
                  transform: 'translate(-50%, -100%)',
                }
              : undefined
          }
          className={
            posAnchor?.visible
              ? 'z-30 pointer-events-auto'
              : 'fixed left-1/2 bottom-[250px] -translate-x-1/2 z-30 pointer-events-auto'
          }
        >
          <button
            onClick={() => {
              clearTimers();
              stopMic();
              onPayOrder(payItem, payPrice);
            }}
            className="relative rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 transition px-4 py-2.5 text-slate-950 font-extrabold shadow-2xl shadow-emerald-500/50 flex items-center gap-2 border-2 border-white animate-bounce"
          >
            <CreditCard className="w-5 h-5" />
            <div className="text-left leading-tight">
              {scenario.actionMode === 'signoff' ? (
                <>
                  <div className="text-[10px] tracking-wider uppercase">
                    {scenario.actionLabelEn ?? 'SIGN OFF'}
                  </div>
                  <div className="text-sm">{scenario.actionLabelZh ?? '确认对齐'}</div>
                </>
              ) : scenario.isCustom || payPrice <= 0 ? (
                <>
                  <div className="text-[10px] tracking-wider uppercase">FINISH</div>
                  <div className="text-sm">完成并复盘</div>
                </>
              ) : (
                <>
                  <div className="text-[10px] tracking-wider uppercase">
                    点此刷卡 · TAP TO PAY
                  </div>
                  <div className="text-base">${payPrice.toFixed(2)}</div>
                </>
              )}
            </div>
            {posAnchor?.visible && (
              <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-emerald-500 border-r-2 border-b-2 border-white rotate-45" />
            )}
          </button>
        </div>
      )}

      {/* 底部单焦点对话卡（屏幕唯一视觉焦点，绝不分散注意力！） */}
      <div className="fixed inset-x-0 bottom-0 z-30 pointer-events-none flex flex-col items-center px-2.5 sm:px-4 pb-2.5 sm:pb-3.5">
        <div className="w-full max-w-xl pointer-events-auto space-y-2">
          {/* 中文双版本急救抽屉 */}
          {showRescue && (
            <div className="rounded-2xl bg-slate-900/95 border border-amber-400/50 backdrop-blur-xl p-3.5 shadow-2xl space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <HelpCircle className="w-4 h-4" />
                  中文急救：输入想说的话，秒出「简单版 + 地道版」
                </div>
                <button
                  onClick={() => setShowRescue(false)}
                  className="text-slate-400 hover:text-white p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleRescueSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={rescueQuery}
                  onChange={(e) => setRescueQuery(e.target.value)}
                  placeholder="例如：我觉得这个太慢了，能不能换个方案"
                  className="flex-1 rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={rescueLoading || !rescueQuery.trim()}
                  className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold disabled:opacity-50"
                >
                  {rescueLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : '生成'}
                </button>
              </form>
              {rescueError && <div className="text-xs text-rose-300">{rescueError}</div>}
              {rescueResult && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-2.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">
                        简单急救版
                      </span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => handleEchoLeadIn(rescueResult.survival_en)}
                          className="px-2 py-0.5 rounded bg-sky-500/25 text-[11px] font-bold text-sky-200"
                        >
                          带读
                        </button>
                        <button
                          type="button"
                          onClick={() => useRescueSentence(rescueResult.survival_en)}
                          className="px-2 py-0.5 rounded bg-slate-700 text-[11px] text-slate-200"
                        >
                          填入
                        </button>
                      </div>
                    </div>
                    <div className="text-xs font-bold text-white">{rescueResult.survival_en}</div>
                  </div>
                  <div className="rounded-xl bg-slate-800/80 border border-emerald-500/35 p-2.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                        地道进阶版
                      </span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => handleEchoLeadIn(rescueResult.native_en)}
                          className="px-2 py-0.5 rounded bg-emerald-500/25 text-[11px] font-bold text-emerald-200"
                        >
                          带读
                        </button>
                        <button
                          type="button"
                          onClick={() => useRescueSentence(rescueResult.native_en)}
                          className="px-2 py-0.5 rounded bg-slate-700 text-[11px] text-slate-200"
                        >
                          填入
                        </button>
                      </div>
                    </div>
                    <div className="text-xs font-bold text-emerald-200">{rescueResult.native_en}</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 主对话卡 */}
          <div className="rounded-2xl bg-slate-950/92 border-2 border-emerald-500/55 backdrop-blur-xl shadow-2xl overflow-hidden">
            {/* 极简顶栏 */}
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-800/90 bg-slate-900/75">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: scenario.themeColor }}
                />
                <span className="text-xs font-bold uppercase text-amber-300 truncate">
                  {scenario.npcName} · {scenario.roleTitleZh}
                </span>
                {!apiConfig.apiKey.trim() && (
                  <button
                    onClick={onOpenSettings}
                    className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  >
                    演示模式
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {stage !== 1 && (
                  <button
                    onClick={() => setManualShowZh((v) => !v)}
                    className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium ${
                      manualShowZh
                        ? 'bg-sky-500/25 text-sky-200'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <Languages className="w-3.5 h-3.5" />
                    翻译
                  </button>
                )}
                {(isCompleted || userTurnCount >= 2) && (
                  <button
                    onClick={() => {
                      clearTimers();
                      stopMic();
                      onOpenDebrief();
                    }}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-500/25 text-indigo-200 hover:bg-indigo-500/40 text-[11px] font-bold"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    复盘
                  </button>
                )}
                <button
                  onClick={() => {
                    lastSpokenMsgIdRef.current = null;
                    onResetConversation();
                  }}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                  title="重来本关"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    clearTimers();
                    stopMic();
                    stopSpeaking();
                    onClose();
                  }}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                  title="退出对话"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 对话主体：1. NPC 台词 + 2. 唯一的“这一轮你说什么”焦点卡 */}
            <div className="px-3.5 py-2.5 space-y-2.5">
              {/* 1. NPC 说的话 */}
              {latestNpcMsg && (
                <div className="flex items-start justify-between gap-2">
                  <div
                    className="flex-1 space-y-0.5 cursor-pointer"
                    onClick={() => {
                      if (isSubtitleBlurred) setPeekSubtitles(true);
                    }}
                  >
                    <p
                      className={`text-sm sm:text-base font-semibold text-white leading-snug transition-all duration-500 ${
                        isSubtitleBlurred ? 'blur-[6px] opacity-50 select-none' : ''
                      }`}
                    >
                      {latestNpcMsg.textEn}
                    </p>
                    {isSubtitleBlurred && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-sky-300">
                        <Eye className="w-3 h-3" />
                        {stage === 3 ? '盲听模式 · 点此偷看字幕' : '👂 先用耳朵听，说完自动清晰'}
                      </span>
                    )}
                    {showChineseTranslation && latestNpcMsg.textZh && !isSubtitleBlurred && (
                      <p className="text-xs text-sky-300/90">{latestNpcMsg.textZh}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => {
                        stopMic();
                        setNpcSpeaking(true);
                        speakEnglish(latestNpcMsg.textEn, apiConfig.speechRate, {
                          onEnd: () => setNpcSpeaking(false),
                        });
                      }}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400"
                      title="重听"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        stopMic();
                        setNpcSpeaking(true);
                        speakEnglish(latestNpcMsg.textEn, 0.7, {
                          onEnd: () => setNpcSpeaking(false),
                        });
                      }}
                      className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs"
                      title="🐢 0.7x 慢速重听"
                    >
                      🐢
                    </button>
                  </div>
                </div>
              )}

              {/* 2. 唯一聚焦的「轮到你说」三阶学习区（彻底消灭“完全不知道说什么”！） */}
              {!isCompleted && !loading && (
                <div className="rounded-xl bg-slate-900/95 border border-emerald-500/35 px-3 py-2.5 space-y-1.5">
                  {stage === 1 && (
                    <>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-emerald-300 font-bold">
                          🎬 第1阶·剧本跟演（照着念完就行）：{focusScriptZh}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-sm sm:text-base font-extrabold text-amber-200 leading-snug">
                          “{focusScriptEn}”
                        </div>
                        <button
                          type="button"
                          onClick={() => handleEchoLeadIn(focusScriptEn)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold shadow shrink-0"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          听完跟演
                        </button>
                      </div>
                    </>
                  )}

                  {stage === 2 && (
                    <>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-sky-300 font-bold">
                          🧩 第2阶·挖空复述（补出空格直接整句说出）：
                        </span>
                        <span className="text-slate-400">
                          {activeStep.clozeHintZh ?? '点空格可偷看'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="text-sm sm:text-base font-bold text-white leading-relaxed flex flex-wrap items-center gap-x-1 gap-y-1">
                          {clozeSegments.map((seg, i) =>
                            seg.type === 'text' ? (
                              <span key={i}>{seg.value}</span>
                            ) : (
                              <button
                                key={i}
                                type="button"
                                onClick={() =>
                                  setRevealedBlanks((prev) =>
                                    prev.includes(seg.blankIdx!)
                                      ? prev
                                      : [...prev, seg.blankIdx!]
                                  )
                                }
                                className={`px-2 py-0.5 rounded-lg border text-sm font-extrabold transition ${
                                  revealedBlanks.includes(seg.blankIdx!)
                                    ? 'bg-amber-400/20 border-amber-400/60 text-amber-200'
                                    : 'bg-sky-500/20 border-sky-400/60 text-sky-300 hover:bg-sky-500/30'
                                }`}
                                title="想不起来点此偷看"
                              >
                                {revealedBlanks.includes(seg.blankIdx!)
                                  ? seg.value
                                  : '______'}
                              </button>
                            )
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleEchoLeadIn(focusScriptEn)}
                          className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold shrink-0"
                        >
                          🔊 听原句
                        </button>
                      </div>
                    </>
                  )}

                  {stage === 3 && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-amber-200 font-bold">
                        🔥 第3阶·脱稿实战：{activeStep.goalZh}
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">自由发挥</span>
                    </div>
                  )}
                </div>
              )}

              {/* 实时语音状态（极简一行） */}
              {echoPhrase && (
                <div className="text-xs text-amber-200 bg-amber-500/15 border border-amber-400/40 rounded-xl px-3 py-1.5 flex items-center justify-between">
                  <span>🎧 示范朗读中，读完立刻轮到你张嘴跟读…</span>
                  <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                </div>
              )}

              {pointedProp && !loading && (
                <div className="text-xs text-emerald-200 bg-emerald-500/15 border border-emerald-400/40 rounded-xl px-3 py-1.5 flex items-center justify-between">
                  <span>
                    👉 正在指着 <strong>{pointedProp.nameEn}</strong>（{pointedProp.nameZh}）
                  </span>
                  <button
                    onClick={() => onPointProp(null)}
                    className="text-[11px] text-slate-300 hover:text-white"
                  >
                    取消
                  </button>
                </div>
              )}

              {isRecording && !loading && (
                <div
                  className={`rounded-xl px-3 py-1.5 border text-xs flex items-center justify-between gap-2 ${
                    turnEval?.isIncomplete && liveText
                      ? 'bg-sky-500/15 border-sky-400/45 text-sky-100'
                      : 'bg-emerald-500/15 border-emerald-400/45 text-emerald-100'
                  }`}
                >
                  <span className="truncate font-medium">
                    {liveText
                      ? `🎤 "${liveText}${turnEval?.isIncomplete ? '…' : ''}"`
                      : stage === 1
                        ? '🎤 麦克风已开，照着上面黄色句子直接念出来就行…'
                        : '🎤 正在聆听，直接开口说英文（想词停顿不会掐断）…'}
                  </span>
                  {liveText && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={handleEditLiveText}
                        className="text-[11px] px-2 py-0.5 rounded bg-slate-900/80 text-amber-200"
                      >
                        <Edit3 className="w-3 h-3 inline mr-0.5" />
                        改词
                      </button>
                      <button
                        type="button"
                        onClick={() => commitCurrentSpeech(true)}
                        className="text-[11px] px-2 py-0.5 rounded bg-emerald-500 text-slate-950 font-bold"
                      >
                        发送
                      </button>
                    </div>
                  )}
                </div>
              )}

              {loading && (
                <div className="text-xs text-slate-200 bg-slate-900 rounded-xl px-3 py-1.5 flex items-center justify-between">
                  <span>
                    {wasHesitationRescue
                      ? `🤝 ${scenario.npcName} 正在善意帮你接话…`
                      : `🤖 ${scenario.npcName} 正在回应…`}
                  </span>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                </div>
              )}

              {idleHint && !isRecording && !npcSpeaking && !loading && !echoPhrase && (
                <button
                  type="button"
                  onClick={() => beginListening(false)}
                  className="w-full text-left text-xs text-slate-300 bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-1.5 flex items-center justify-between"
                >
                  <span>💤 {idleHint}</span>
                  <span className="text-emerald-400 font-bold">点此开麦</span>
                </button>
              )}

              {(errorText || voiceError) && (
                <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3 py-1.5">
                  {errorText || voiceError}
                </div>
              )}
            </div>

            {/* 底部麦克风 + 输入框 + 中文求助 */}
            <div className="px-3.5 py-2 border-t border-slate-800/90 bg-slate-900/85 space-y-1.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleMicButton}
                  disabled={loading}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition shrink-0 ${
                    isRecording
                      ? 'bg-rose-500 text-white mic-recording'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  } disabled:opacity-50`}
                >
                  {isRecording ? (
                    <>
                      <MicOff className="w-4 h-4" />
                      {liveText ? '发送' : '停麦'}
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4" />
                      开口说
                    </>
                  )}
                </button>

                <form onSubmit={handleManualSend} className="flex-1 flex items-center gap-1.5 min-w-0">
                  <input
                    ref={inputRef}
                    type="text"
                    value={inputText}
                    onFocus={() => {
                      if (isRecording) stopMic();
                    }}
                    onChange={(e) => setInputText(e.target.value)}
                    disabled={loading}
                    placeholder="直接开口说，或在这里打字…"
                    className="w-full rounded-xl bg-slate-800 border border-slate-700 focus:border-emerald-400 px-3 py-1.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loading || !inputText.trim()}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 disabled:opacity-40 shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => setShowRescue((v) => !v)}
                  className={`flex items-center gap-1 px-2.5 py-2 rounded-xl border text-xs font-bold shrink-0 ${
                    showRescue
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-slate-800 border-slate-700 text-amber-300'
                  }`}
                >
                  <HelpCircle className="w-4 h-4" />
                  <span className="hidden sm:inline">求助</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onToggleHandsFree}
                    className="inline-flex items-center gap-1 hover:text-slate-200"
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                        handsFree
                          ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                          : 'border-slate-600'
                      }`}
                    >
                      {handsFree && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                    <Headphones className="w-3 h-3 text-emerald-400" />
                    <span className={handsFree ? 'text-emerald-300' : ''}>免手点</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleDelayedSubtitles}
                    className="inline-flex items-center gap-1 hover:text-slate-200"
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                        apiConfig.delayedSubtitles
                          ? 'bg-sky-500 border-sky-400 text-slate-950'
                          : 'border-slate-600'
                      }`}
                    >
                      {apiConfig.delayedSubtitles && (
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      )}
                    </span>
                    <span className={apiConfig.delayedSubtitles ? 'text-sky-300' : ''}>
                      👂 先听后显字幕
                    </span>
                  </button>
                </div>

                {isCompleted && (
                  <span className="text-emerald-400 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    本关已通关
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
