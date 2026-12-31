import React, { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Brain,
  CheckCircle2,
  Compass,
  Flame,
  MapPin,
  MessageCircle,
  Settings,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wallet,
  Wand2,
  X,
} from 'lucide-react';
import { CAMPAIGNS } from './data/campaigns';
import { DEFAULT_API_CONFIG, DIFFICULTY_LEVELS } from './data/scenarios';
import { ScreenAnchorPos, TownSceneController } from './scene/TownScene';
import {
  detectLocalUsedSkills,
  generateDebriefReport,
  loadApiConfig,
  saveApiConfig,
  sendNpcTurn,
} from './services/llm';
import {
  addInventoryItem,
  addMasteredSkills,
  addTownMemoryFacts,
  computeLevelInfo,
  loadPlayerProgress,
  loadTownMemory,
  recordScenarioStageMastery,
  removeTownMemoryFact,
  savePlayerProgress,
} from './services/memory';
import {
  playCritHit,
  playItemPickup,
  playLevelUp,
  playOvenDing,
  playPropPop,
  playStepDing,
  playTapToPay,
  setSfxMuted,
} from './services/sfx';
import { speakEnglish, stopSpeaking } from './services/speech';
import {
  ApiConfig,
  CampaignId,
  ChatMessage,
  CounterProp,
  DebriefReport,
  DifficultyLevel,
  LearningStage,
  NpcScenario,
  PlayerProgressState,
  PropVisualType,
  TownMemoryState,
} from './types';
import { VirtualJoystick } from './components/VirtualJoystick';
import { SettingsModal } from './components/SettingsModal';
import { DialoguePanel } from './components/DialoguePanel';
import { DebriefModal } from './components/DebriefModal';
import { PreMissionPrepModal } from './components/PreMissionPrepModal';
import { AnywhereDoorModal } from './components/AnywhereDoorModal';
import { TownMemoryModal } from './components/TownMemoryModal';
import { InventoryModal } from './components/InventoryModal';
import { EntrepreneurMode } from './components/EntrepreneurMode';

interface BattlePopup {
  id: number;
  title: string;
  subtitle: string;
  isCrit: boolean;
}

function makeInitialMessagesFor(
  sc: NpcScenario,
  difficulty: DifficultyLevel = 'lv1'
): ChatMessage[] {
  const useSimple = difficulty === 'lv1' && Boolean(sc.openingEnSimple);
  return [
    {
      id: `${sc.id}-open-${difficulty}`,
      sender: 'npc',
      textEn: useSimple ? sc.openingEnSimple! : sc.openingEn,
      textZh: useSimple ? sc.openingZhSimple! : sc.openingZh,
      keywords: sc.steps[0].keywords,
      hints: sc.steps[0].sampleSentences,
      readyToPay: false,
      stepIndexAtTurn: 0,
    },
  ];
}

const ALL_BUILT_IN_SCENARIOS: NpcScenario[] = CAMPAIGNS.flatMap(
  (c) => c.scenarios
);

function createInitialHistory(
  difficulty: DifficultyLevel = 'lv1'
): Record<string, ChatMessage[]> {
  const map: Record<string, ChatMessage[]> = {};
  for (const sc of ALL_BUILT_IN_SCENARIOS) {
    map[sc.id] = makeInitialMessagesFor(sc, difficulty);
  }
  return map;
}

function createInitialSteps(): Record<string, number> {
  const map: Record<string, number> = {};
  for (const sc of ALL_BUILT_IN_SCENARIOS) {
    map[sc.id] = 0;
  }
  return map;
}

function getEmojiForItem(scenario: NpcScenario, itemName: string): string {
  const lower = itemName.toLowerCase();
  if (lower.includes('offer')) return '🏆';
  if (lower.includes('metrics') || lower.includes('chart') || lower.includes('deck')) return '📊';
  if (lower.includes('prd') || lower.includes('ux') || lower.includes('sprint') || lower.includes('note') || lower.includes('context'))
    return '📄';
  if (lower.includes('latte') || lower.includes('iced')) return '🧋';
  if (lower.includes('flat') || lower.includes('coffee') || lower.includes('black')) return '☕';
  if (lower.includes('croissant')) return '🥐';
  if (lower.includes('cinnamon') || lower.includes('roll')) return '🥨';
  if (lower.includes('bread') || lower.includes('sourdough')) return '🥖';
  if (lower.includes('lozenge') || lower.includes('pain') || lower.includes('vitamin')) return '💊';
  return scenario.isCustom ? '🏆' : '🎁';
}

function inferPropTypeForOrder(
  scenario: NpcScenario,
  itemName: string
): PropVisualType {
  const lower = itemName.toLowerCase();
  if (lower.includes('offer')) return 'offer_folder';
  if (lower.includes('metrics') || lower.includes('chart') || lower.includes('deck'))
    return 'chart_tablet';
  if (lower.includes('prd') || lower.includes('brief') || lower.includes('note') || lower.includes('context'))
    return 'prd_doc';
  if (lower.includes('sprint') || lower.includes('ux') || lower.includes('ticket'))
    return 'sticky_notes';
  if (lower.includes('iced') || lower.includes('latte')) return 'iced_cup';
  if (lower.includes('oat')) return 'oat_milk';
  if (lower.includes('flat') || lower.includes('black') || lower.includes('coffee')) return 'cup';
  if (lower.includes('croissant')) return 'croissant';
  if (lower.includes('cinnamon') || lower.includes('roll')) return 'cinnamon_roll';
  if (lower.includes('sourdough') || lower.includes('loaf')) return 'bread_loaf';
  if (lower.includes('lozenge') || lower.includes('throat')) return 'lozenge_box';
  if (lower.includes('pain')) return 'pill_bottle';
  if (lower.includes('vitamin')) return 'vit_c';
  return scenario.counterProps[0]?.visualType ?? 'cup';
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<TownSceneController | null>(null);

  const [appMode, setAppMode] = useState<'entrepreneur' | 'legacy'>('entrepreneur');
  const [campaignId, setCampaignId] = useState<CampaignId>('pm_office');
  const activeCampaign =
    CAMPAIGNS.find((c) => c.id === campaignId) ?? CAMPAIGNS[0];
  const currentScenarios = activeCampaign.scenarios;

  const [apiConfig, setApiConfig] = useState<ApiConfig>(() =>
    loadApiConfig(DEFAULT_API_CONFIG)
  );
  const [townMemory, setTownMemory] = useState<TownMemoryState>(loadTownMemory);
  const [progress, setProgress] = useState<PlayerProgressState>(loadPlayerProgress);
  const [sfxOff, setSfxOff] = useState(false);

  const [showSettings, setShowSettings] = useState(false);
  const [showMemoryWall, setShowMemoryWall] = useState(false);
  const [showAnywhereDoor, setShowAnywhereDoor] = useState(false);
  const [showInventory, setShowInventory] = useState(false);

  const [nearbyNpc, setNearbyNpc] = useState<NpcScenario | null>(null);
  const [prepScenario, setPrepScenario] = useState<NpcScenario | null>(null);
  const [activeNpc, setActiveNpc] = useState<NpcScenario | null>(null);

  const [inspectedProp, setInspectedProp] = useState<CounterProp | null>(null);
  const [pointedProp, setPointedProp] = useState<CounterProp | null>(null);
  const [posAnchor, setPosAnchor] = useState<ScreenAnchorPos | null>(null);
  const [isPayingAnim, setIsPayingAnim] = useState(false);

  const [histories, setHistories] = useState<Record<string, ChatMessage[]>>(() =>
    createInitialHistory(loadApiConfig(DEFAULT_API_CONFIG).difficulty)
  );
  const [stepIndices, setStepIndices] =
    useState<Record<string, number>>(createInitialSteps);
  const [usedSkillsMap, setUsedSkillsMap] = useState<Record<string, string[]>>({});
  const [vibeMap, setVibeMap] = useState<Record<string, number>>({});
  const [comboCount, setComboCount] = useState(0);
  const [preppedIds, setPreppedIds] = useState<string[]>([]);

  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [walletBalance, setWalletBalance] = useState(25.0);
  const [totalWordsSpoken, setTotalWordsSpoken] = useState(0);

  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [battlePopup, setBattlePopup] = useState<BattlePopup | null>(null);
  const [levelUpBanner, setLevelUpBanner] = useState<{
    level: number;
    titleZh: string;
  } | null>(null);

  const [debriefScenario, setDebriefScenario] = useState<NpcScenario | null>(null);
  const [debriefReport, setDebriefReport] = useState<DebriefReport | null>(null);
  const [debriefLoading, setDebriefLoading] = useState(false);

  const activeNpcRef = useRef<NpcScenario | null>(null);
  activeNpcRef.current = activeNpc;
  const preppedIdsRef = useRef<string[]>([]);
  preppedIdsRef.current = preppedIds;
  const handlePayRef = useRef<(itemName: string, price: number) => void>(() => {});
  const historiesRef = useRef<Record<string, ChatMessage[]>>(histories);
  historiesRef.current = histories;
  const completedIdsRef = useRef<string[]>(completedIds);
  completedIdsRef.current = completedIds;

  const levelInfo = computeLevelInfo(progress.xp);
  const campaignMemoryFacts = townMemory.facts.filter(
    (f) =>
      f.sourceShopZh === '我的设定' ||
      (f.campaignId ? f.campaignId === campaignId : campaignId === 'town')
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  const triggerBattlePopup = (title: string, subtitle: string, isCrit: boolean) => {
    const id = Date.now() + Math.random();
    setBattlePopup({ id, title, subtitle, isCrit });
    window.setTimeout(() => {
      setBattlePopup((prev) => (prev?.id === id ? null : prev));
    }, 1950);
  };

  const awardXp = (delta: number) => {
    setProgress((prev) => {
      const oldLv = computeLevelInfo(prev.xp).level;
      const nextXp = prev.xp + delta;
      const nextInfo = computeLevelInfo(nextXp);
      const nextState: PlayerProgressState = { ...prev, xp: nextXp };
      savePlayerProgress(nextState);

      if (nextInfo.level > oldLv) {
        window.setTimeout(() => {
          playLevelUp();
          setLevelUpBanner({ level: nextInfo.level, titleZh: nextInfo.titleZh });
          window.setTimeout(() => setLevelUpBanner(null), 3200);
        }, 320);
      }
      return nextState;
    });
  };

  useEffect(() => {
    if (appMode !== 'legacy' || !mountRef.current) return;
    const ctrl = new TownSceneController(
      mountRef.current,
      currentScenarios,
      {
        onNearbyNpcChange: (npc) => setNearbyNpc(npc),
        onNpcClick: (npc) => enterScenarioEntry(npc),
        onPropClick: (prop) => handle3DPropClick(prop),
        onPosClick: (scenarioId) => {
          const cur = activeNpcRef.current;
          if (cur && cur.id === scenarioId && !completedIdsRef.current.includes(scenarioId)) {
            const msgs = historiesRef.current[scenarioId] ?? [];
            const lastNpc = [...msgs].reverse().find((m) => m.sender === 'npc');
            handlePayRef.current(
              lastNpc?.itemOrdered ?? cur.lootNameEn ?? cur.menu[0]?.name ?? 'Item',
              lastNpc?.price ?? cur.menu[0]?.price ?? 0
            );
          }
        },
        onPosAnchorUpdate: (pos) => setPosAnchor(pos),
        onPortalClick: () => {
          ctrl.teleportToPortal();
          setShowAnywhereDoor(true);
        },
      },
      activeCampaign.theme
    );
    controllerRef.current = ctrl;
    ctrl.setCompletedIds(completedIdsRef.current);

    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }

    return () => {
      ctrl.dispose();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId, appMode]);

  const handleSwitchCampaign = (nextId: CampaignId) => {
    if (nextId === campaignId) return;
    stopSpeaking();
    setActiveNpc(null);
    setPrepScenario(null);
    setInspectedProp(null);
    setPointedProp(null);
    setNearbyNpc(null);
    setPosAnchor(null);
    setCampaignId(nextId);
    const target = CAMPAIGNS.find((c) => c.id === nextId);
    if (target) {
      showToast(`🗺️ 已进入副本：${target.nameZh}（${target.badge}）`);
    }
  };

  const isAnyModalOpen = Boolean(
    activeNpc ||
      prepScenario ||
      showSettings ||
      debriefScenario ||
      showMemoryWall ||
      showAnywhereDoor ||
      showInventory
  );

  useEffect(() => {
    controllerRef.current?.setControlsLocked(isAnyModalOpen);
    controllerRef.current?.setActiveNpc(activeNpc?.id ?? null);
  }, [isAnyModalOpen, activeNpc]);

  useEffect(() => {
    controllerRef.current?.setCompletedIds(completedIds);
  }, [completedIds]);

  useEffect(() => {
    const activePropId = pointedProp?.id ?? inspectedProp?.id ?? null;
    controllerRef.current?.setPointedPropId(activePropId);
  }, [pointedProp, inspectedProp]);

  // 同步当前店铺是否进入「待付款」状态，让 3D POS 机屏幕亮绿灯并投影按钮坐标！
  useEffect(() => {
    if (!activeNpc || completedIds.includes(activeNpc.id) || isPayingAnim) {
      controllerRef.current?.setPayReadyNpc(null);
      setPosAnchor(null);
      return;
    }
    const msgs = histories[activeNpc.id] ?? [];
    const lastNpc = [...msgs].reverse().find((m) => m.sender === 'npc');
    const stepIdx = stepIndices[activeNpc.id] ?? 0;
    const ready =
      Boolean(lastNpc?.readyToPay) || stepIdx >= activeNpc.steps.length - 1;
    controllerRef.current?.setPayReadyNpc(ready ? activeNpc.id : null);
  }, [activeNpc, histories, stepIndices, completedIds, isPayingAnim]);

  const enterScenarioEntry = (npc: NpcScenario) => {
    setInspectedProp(null);
    setErrorText(null);
    if (!preppedIdsRef.current.includes(npc.id)) {
      setPrepScenario(npc);
    } else {
      setActiveNpc(npc);
      controllerRef.current?.triggerNpcPerformance(npc.id, {
        action: 'wave',
        propType: npc.counterProps[0]?.visualType ?? 'none',
        mood: 'happy',
      });
    }
  };

  const handle3DPropClick = (prop: CounterProp) => {
    playPropPop();
    const currentActive = activeNpcRef.current;
    if (currentActive) {
      setPointedProp(prop);
      showToast(`👉 你指了指【${prop.nameEn} · ${prop.nameZh}】，直接开口提问即可！`);
      return;
    }
    setInspectedProp(prop);
    speakEnglish(prop.nameEn, apiConfig.speechRate);
  };

  const handleStartFromPrep = (scenario: NpcScenario) => {
    setPreppedIds((prev) =>
      prev.includes(scenario.id) ? prev : [...prev, scenario.id]
    );
    setPrepScenario(null);
    setComboCount(0);
    setActiveNpc(scenario);

    // 进店开场 NPC 立刻招手并举起店内招牌实物迎接！
    controllerRef.current?.triggerNpcPerformance(scenario.id, {
      action: scenario.counterProps[0] ? 'hold_item' : 'wave',
      propType: scenario.counterProps[0]?.visualType ?? 'none',
      mood: 'happy',
    });
  };

  const handleCustomScenarioGenerated = (scenario: NpcScenario) => {
    setShowAnywhereDoor(false);
    setHistories((prev) => ({
      ...prev,
      [scenario.id]: makeInitialMessagesFor(scenario, apiConfig.difficulty),
    }));
    setStepIndices((prev) => ({ ...prev, [scenario.id]: 0 }));
    setVibeMap((prev) => ({ ...prev, [scenario.id]: 15 }));
    setPointedProp(null);
    setPrepScenario(scenario);
    showToast(`✨ 任意门已开启：「${scenario.shopNameZh}」准备就绪！`);
  };

  const handleTeleport = (npc: NpcScenario) => {
    setInspectedProp(null);
    controllerRef.current?.teleportToScenario(npc);
    showToast(`已传送至 ${npc.shopNameZh}（点柜台实物学词，或点 NPC 开聊）`);
  };

  const updateAndSaveConfig = (next: ApiConfig) => {
    setApiConfig(next);
    saveApiConfig(next);
  };

  const handleSaveConfig = (next: ApiConfig) => {
    updateAndSaveConfig(next);
    showToast(
      next.apiKey.trim()
        ? `已保存配置：${next.model}`
        : '已清空 Key，当前为离线演示模式'
    );
  };

  const handleChangeStage = (stage: LearningStage) => {
    const mappedDifficulty: DifficultyLevel =
      stage === 1 ? 'lv1' : stage === 2 ? 'lv2' : 'lv3';
    const meta = DIFFICULTY_LEVELS.find((d) => d.id === mappedDifficulty);
    const next: ApiConfig = {
      ...apiConfig,
      learningStage: stage,
      difficulty: mappedDifficulty,
      speechRate: meta?.defaultSpeechRate ?? apiConfig.speechRate,
    };
    updateAndSaveConfig(next);
    const labels: Record<LearningStage, string> = {
      1: '🎬 第1阶·剧本跟演（照着1句标准台词跟读，0压力开口）',
      2: '🧩 第2阶·挖空复述（挖掉2个核心词，回忆完整说出）',
      3: '🔥 第3阶·脱稿实战（无台词自由对话，NPC 随机变招）',
    };
    showToast(`已切换至 ${labels[stage]}`);
  };

  const handleToggleDelayedSubtitles = () => {
    const next: ApiConfig = {
      ...apiConfig,
      delayedSubtitles: !apiConfig.delayedSubtitles,
    };
    updateAndSaveConfig(next);
    showToast(
      next.delayedSubtitles
        ? '已开启「先听后显字幕」：NPC 说话时先盲听，说完自动揭晓核对'
        : '已关闭延迟字幕：实时同步显示字幕'
    );
  };

  const handleToggleHandsFree = () => {
    const next: ApiConfig = {
      ...apiConfig,
      handsFreeVoice: !apiConfig.handsFreeVoice,
    };
    updateAndSaveConfig(next);
    showToast(
      next.handsFreeVoice
        ? '已开启语义免手点模式：想词停顿多等 · 卡壳善意接茬'
        : '已切回手动点击模式'
    );
  };

  const handleToggleSfx = () => {
    const nextMuted = !sfxOff;
    setSfxOff(nextMuted);
    setSfxMuted(nextMuted);
    if (!nextMuted) playPropPop();
  };

  const recordUnlockedSkills = (
    scenario: NpcScenario,
    skillIds: string[]
  ): number => {
    if (skillIds.length === 0) return 0;
    const prevIds = usedSkillsMap[scenario.id] ?? [];
    const newlyUnlocked = skillIds.filter((id) => !prevIds.includes(id));
    if (newlyUnlocked.length === 0) return 0;

    const merged = Array.from(new Set([...prevIds, ...newlyUnlocked]));
    setUsedSkillsMap((prev) => ({ ...prev, [scenario.id]: merged }));

    const matchedCards = scenario.targetSkills.filter((sk) =>
      newlyUnlocked.includes(sk.id)
    );
    if (matchedCards.length > 0) {
      setTownMemory((prev) =>
        addMasteredSkills(
          prev,
          matchedCards.map((c) => ({
            phrase: c.phrase,
            zh: c.zh,
            shopNameZh: scenario.shopNameZh,
          }))
        )
      );
      playCritHit();
      awardXp(50 * matchedCards.length);
      triggerBattlePopup(
        `⚡ 地道暴击 CRITICAL! +${50 * matchedCards.length} XP`,
        `打出技能牌「${matchedCards[0].phrase}」`,
        true
      );
    }
    return matchedCards.length;
  };

  const handleSendUserText = async (
    userText: string,
    options?: { hesitatedMidSentence?: boolean }
  ) => {
    if (!activeNpc || loading) return;
    setErrorText(null);

    const scenario = activeNpc;
    const prevMessages = histories[scenario.id] ?? [];
    const currentStepIdx = stepIndices[scenario.id] ?? 0;
    const currentPointed = pointedProp;

    const words = userText.trim().split(/\s+/).filter(Boolean).length;
    setTotalWordsSpoken((w) => w + words);

    const localSkills = detectLocalUsedSkills(scenario, userText);
    const critFromLocal = recordUnlockedSkills(scenario, localSkills);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      textEn: options?.hesitatedMidSentence ? `${userText}...` : userText,
      stepIndexAtTurn: currentStepIdx,
      pointedPropName: currentPointed?.nameEn,
    };

    setHistories((prev) => ({
      ...prev,
      [scenario.id]: [...(prev[scenario.id] ?? []), userMsg],
    }));
    if (currentPointed) setPointedProp(null);

    setLoading(true);
    try {
      const { response, isDemo } = await sendNpcTurn({
        config: apiConfig,
        scenario,
        history: prevMessages,
        currentStepIndex: currentStepIdx,
        userText,
        hesitatedMidSentence: options?.hesitatedMidSentence,
        pointedProp: currentPointed,
        townMemoryFacts: campaignMemoryFacts,
      });

      const critFromLlm =
        response.used_skill_ids && response.used_skill_ids.length > 0
          ? recordUnlockedSkills(scenario, response.used_skill_ids)
          : 0;
      const gotCrit = critFromLocal + critFromLlm > 0;

      // 触发 3D NPC 动作演出（拿面包/举燕麦奶/烤箱冒热气/挥手/跳跃 + 表情气泡）
      if (response.npc_action) {
        controllerRef.current?.triggerNpcPerformance(scenario.id, {
          action: response.npc_action,
          propType: response.show_prop,
          mood: gotCrit ? 'impressed' : response.npc_mood,
        });
        if (response.npc_action === 'warm_oven') {
          playOvenDing();
        } else if (response.show_prop && response.show_prop !== 'none' && !gotCrit) {
          playPropPop();
        }
      }

      const nextStepIdx = response.step_passed
        ? Math.min(currentStepIdx + 1, scenario.steps.length - 1)
        : currentStepIdx;

      if (nextStepIdx !== currentStepIdx) {
        setStepIndices((prev) => ({ ...prev, [scenario.id]: nextStepIdx }));
      }

      // RPG 连击、好感/说服槽与 XP 结算
      if (!options?.hesitatedMidSentence) {
        const nextCombo = comboCount + 1;
        setComboCount(nextCombo);

        const vibeGain = gotCrit ? 35 : response.step_passed ? 24 : 12;
        setVibeMap((prev) => ({
          ...prev,
          [scenario.id]: Math.min(100, (prev[scenario.id] ?? 15) + vibeGain),
        }));

        if (!gotCrit) {
          const baseXp = response.step_passed ? 20 : 12;
          awardXp(baseXp);
          playStepDing();
          triggerBattlePopup(
            `✨ +${baseXp} XP${nextCombo >= 2 ? ` · COMBO x${nextCombo}` : ''}`,
            scenario.isCustom
              ? `对方防线 -${vibeGain}%`
              : `${scenario.npcName} 好感度 +${vibeGain}%`,
            false
          );
        }
      }

      const npcMsg: ChatMessage = {
        id: `n-${Date.now()}`,
        sender: 'npc',
        textEn: response.reply_en,
        textZh: response.reply_zh,
        keywords: response.keywords,
        hints: response.hints,
        readyToPay: response.ready_to_pay || nextStepIdx >= scenario.steps.length - 1,
        itemOrdered: response.item_ordered,
        price: response.price,
        stepIndexAtTurn: nextStepIdx,
        isDemo,
      };

      setHistories((prev) => ({
        ...prev,
        [scenario.id]: [...(prev[scenario.id] ?? []), npcMsg],
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '请求失败，请检查 API 配置';
      setErrorText(msg);
    } finally {
      setLoading(false);
    }
  };

  const triggerDebrief = async (
    scenario: NpcScenario,
    historySnapshot: ChatMessage[]
  ) => {
    setDebriefScenario(scenario);
    setDebriefReport(null);
    setDebriefLoading(true);
    const report = await generateDebriefReport({
      config: apiConfig,
      scenario,
      history: historySnapshot,
    });
    setDebriefReport(report);
    setDebriefLoading(false);

    if (report.new_memories && report.new_memories.length > 0) {
      setTownMemory((prev) =>
        addTownMemoryFacts(
          prev,
          report.new_memories!,
          scenario.shopNameZh,
          scenario.campaignId ?? campaignId
        )
      );
    }
  };

  const handlePayOrder = (itemName: string, price: number) => {
    if (!activeNpc || isPayingAnim) return;
    const scenario = activeNpc;
    setIsPayingAnim(true);
    controllerRef.current?.setPayReadyNpc(null);

    const isSignoff = scenario.actionMode === 'signoff';
    const propType = inferPropTypeForOrder(
      scenario,
      scenario.lootNameEn ?? itemName
    );
    const matchedMenu = scenario.menu.find(
      (m) => m.name.toLowerCase() === itemName.toLowerCase()
    );
    const lootNameEn =
      scenario.lootNameEn ??
      (scenario.isCustom ? `${scenario.shopName} Badge` : itemName);
    const lootNameZh =
      scenario.lootNameZh ??
      (scenario.isCustom
        ? `${scenario.shopNameZh} 通关徽章`
        : matchedMenu?.zh ?? itemName);

    const paidNpcMsg: ChatMessage = {
      id: `paid-${Date.now()}`,
      sender: 'npc',
      textEn:
        isSignoff || scenario.isCustom || price <= 0
          ? "Awesome work! We're completely aligned—can't wait to see what you ship next!"
          : `All paid! Enjoy your ${itemName.toLowerCase()}, and have a great one!`,
      textZh:
        isSignoff || scenario.isCustom || price <= 0
          ? '太棒了！我们完全对齐——期待你接下来的推进成果！'
          : `付款成功！请慢用你的 ${itemName}，祝你今天愉快！`,
      readyToPay: false,
    };
    const updatedHistory = [...(histories[scenario.id] ?? []), paidNpcMsg];

    controllerRef.current?.triggerFirstPersonPaySequence(scenario.id, propType, {
      onCardTapHit: () => {
        playTapToPay();
        setVibeMap((prev) => ({ ...prev, [scenario.id]: 100 }));
        if (!isSignoff && !scenario.isCustom && price > 0) {
          setWalletBalance((b) => Math.max(0, Number((b - price).toFixed(2))));
        }
        if (!completedIds.includes(scenario.id)) {
          setCompletedIds((prev) => [...prev, scenario.id]);
        }
        setStepIndices((prev) => ({ ...prev, [scenario.id]: scenario.steps.length }));
        setHistories((prev) => ({ ...prev, [scenario.id]: updatedHistory }));
        // 记录当前关卡已通关的阶段（支持三阶自适应晋级）
        setProgress((prev) =>
          recordScenarioStageMastery(prev, scenario.id, apiConfig.learningStage)
        );
        awardXp(60);
        triggerBattlePopup(
          isSignoff ? `✅ 对齐确认！+60 XP` : `💳 刷卡成功！+60 XP`,
          `获得「${lootNameZh}」并点亮工位/场景！`,
          true
        );
      },
      onLootLaunch: () => {
        playItemPickup();
        setProgress((prev) =>
          addInventoryItem(prev, {
            nameEn: lootNameEn,
            nameZh: lootNameZh,
            shopNameZh: scenario.shopNameZh,
            emoji: getEmojiForItem(scenario, itemName),
          })
        );
        showToast(
          scenario.isCustom
            ? `🎉 任意门场景「${scenario.shopNameZh}」通关！正在生成战后复盘...`
            : `✨ 店铺【${scenario.shopNameZh}】已点亮上色！实物已飞入背包！`
        );
        window.setTimeout(() => {
          setIsPayingAnim(false);
          triggerDebrief(scenario, updatedHistory);
        }, 1050);
      },
    });
  };
  handlePayRef.current = handlePayOrder;

  const handleResetConversation = () => {
    if (!activeNpc) return;
    stopSpeaking();
    const sc = activeNpc;
    setStepIndices((prev) => ({ ...prev, [sc.id]: 0 }));
    setVibeMap((prev) => ({ ...prev, [sc.id]: 15 }));
    setComboCount(0);
    setPointedProp(null);
    setHistories((prev) => ({
      ...prev,
      [sc.id]: makeInitialMessagesFor(sc, apiConfig.difficulty).map((m) => ({
        ...m,
        id: `${m.id}-${Date.now()}`,
      })),
    }));
    setErrorText(null);
  };

  const handleRetryNextStage = (nextStage: LearningStage) => {
    if (!debriefScenario) return;
    const sc = debriefScenario;
    handleChangeStage(nextStage);
    setDebriefScenario(null);
    setStepIndices((prev) => ({ ...prev, [sc.id]: 0 }));
    setCompletedIds((prev) => prev.filter((id) => id !== sc.id));
    setVibeMap((prev) => ({ ...prev, [sc.id]: 15 }));
    setComboCount(0);
    setPointedProp(null);
    const mappedDiff: DifficultyLevel =
      nextStage === 1 ? 'lv1' : nextStage === 2 ? 'lv2' : 'lv3';
    setHistories((prev) => ({
      ...prev,
      [sc.id]: makeInitialMessagesFor(sc, mappedDiff).map((m) => ({
        ...m,
        id: `${m.id}-${Date.now()}`,
      })),
    }));
    setActiveNpc(sc);
  };

  const handleGoNextShopFromDebrief = (next: NpcScenario) => {
    setDebriefScenario(null);
    setActiveNpc(null);
    setPointedProp(null);
    controllerRef.current?.teleportToScenario(next);
    showToast(`已前往下一站：${next.shopNameZh}！点 NPC 领取新委托`);
  };

  const isKeyConfigured = Boolean(apiConfig.apiKey.trim());
  const nextScenarioForDebrief = debriefScenario?.nextScenarioId
    ? ALL_BUILT_IN_SCENARIOS.find((s) => s.id === debriefScenario.nextScenarioId)
    : undefined;
  const litMainShopCount = currentScenarios.filter((s) =>
    completedIds.includes(s.id)
  ).length;

  if (appMode === 'entrepreneur') {
    return (
      <>
        <EntrepreneurMode
          apiConfig={apiConfig}
          sfxOff={sfxOff}
          onToggleSfx={handleToggleSfx}
          onOpenSettings={() => setShowSettings(true)}
          onSwitchToLegacyCampaign={(nextId) => {
            stopSpeaking();
            setCampaignId(nextId);
            setAppMode('legacy');
          }}
        />
        {showSettings && (
          <SettingsModal
            config={apiConfig}
            onSave={handleSaveConfig}
            onClose={() => setShowSettings(false)}
          />
        )}
      </>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-sky-300">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* 顶部 HUD：RPG 角色等级条 + 背包/记忆墙/任意门/音效 */}
      <div className="fixed top-0 inset-x-0 z-20 pointer-events-none p-3 sm:p-4 flex items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-col gap-2">
          <div className="flex items-center gap-2.5 rounded-2xl bg-slate-950/82 border border-white/15 backdrop-blur-md px-3.5 py-2 shadow-lg min-w-[235px]">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex flex-col items-center justify-center text-slate-950 font-black leading-none shadow">
              <span className="text-[9px] opacity-80">LV</span>
              <span className="text-base">{levelInfo.level}</span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs sm:text-sm font-extrabold tracking-tight text-white leading-none flex items-center justify-between gap-2">
                <span className="truncate">
                  {levelInfo.titleZh}{' '}
                  <span className="text-[10px] font-semibold text-emerald-300">
                    V0.6
                  </span>
                </span>
                <span className="text-[10px] text-amber-300 font-bold shrink-0">
                  {progress.xp} XP
                </span>
              </div>

              {/* XP 经验条 */}
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all duration-500"
                  style={{ width: `${levelInfo.percent}%` }}
                />
              </div>

              <div className="text-[10px] text-slate-300 mt-1 flex items-center gap-2">
                <span className="text-emerald-300">
                  本副本 {litMainShopCount}/{currentScenarios.length} 关
                </span>
                <span className="text-slate-600">·</span>
                <span className="flex items-center gap-0.5 text-amber-300">
                  <Wallet className="w-3 h-3" />${walletBalance.toFixed(1)}
                </span>
                <span className="text-slate-600">·</span>
                <span className="flex items-center gap-0.5 text-sky-300">
                  <Flame className="w-3 h-3" />
                  {totalWordsSpoken} 词
                </span>
              </div>
            </div>
          </div>

          {/* 🗺️ 副本一键切换胶囊（创业经营 ⇄ 英语小镇 ⇄ AI 产品实习） */}
          {!activeNpc && !prepScenario && (
            <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-slate-950/75 border border-white/15 backdrop-blur-md p-1 shadow-lg w-fit">
              <button
                onClick={() => {
                  stopSpeaking();
                  setAppMode('entrepreneur');
                }}
                className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition flex items-center gap-1 text-amber-300 hover:text-slate-950 hover:bg-amber-400"
              >
                <span>☕</span>
                <span>返回创业经营</span>
              </button>
              {CAMPAIGNS.map((cp) => {
                const isCur = cp.id === campaignId;
                return (
                  <button
                    key={cp.id}
                    onClick={() => handleSwitchCampaign(cp.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition flex items-center gap-1 ${
                      isCur
                        ? 'bg-emerald-500 text-slate-950 shadow'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                    }`}
                  >
                    <span>{cp.id === 'pm_office' ? '🏢' : '🏡'}</span>
                    <span>{cp.id === 'pm_office' ? 'AI 产品实习副本' : '英语小镇副本'}</span>
                  </button>
                );
              })}
            </div>
          )}

          {!activeNpc && !prepScenario && (
            <div className="hidden sm:flex items-center gap-1.5 rounded-xl bg-slate-950/55 border border-white/10 backdrop-blur-sm px-3 py-1.5 text-[11px] text-slate-200">
              <Compass className="w-3.5 h-3.5 text-emerald-400" />
              {activeCampaign.subtitleZh}
            </div>
          )}
        </div>

        {/* 右上角功能胶囊 */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex flex-wrap justify-end items-center gap-1.5">
            <button
              onClick={() => setShowInventory(true)}
              className="flex items-center gap-1.5 rounded-2xl bg-slate-950/80 hover:bg-slate-900 border border-amber-400/40 backdrop-blur-md px-3 py-2 text-xs font-bold text-amber-200 shadow-lg transition"
            >
              <Backpack className="w-4 h-4 text-amber-400" />
              <span>背包 ({progress.inventory.length})</span>
            </button>

            <button
              onClick={() => setShowMemoryWall(true)}
              className="flex items-center gap-1.5 rounded-2xl bg-slate-950/80 hover:bg-slate-900 border border-sky-400/35 backdrop-blur-md px-3 py-2 text-xs font-semibold text-sky-200 shadow-lg transition"
            >
              <Brain className="w-4 h-4 text-sky-400" />
              <span className="hidden sm:inline">记忆墙 ({townMemory.facts.length})</span>
            </button>

            <button
              onClick={() => {
                controllerRef.current?.teleportToPortal();
                setShowAnywhereDoor(true);
              }}
              className="flex items-center gap-1.5 rounded-2xl bg-indigo-600/90 hover:bg-indigo-500 border border-indigo-300/40 backdrop-blur-md px-3 py-2 text-xs font-extrabold text-white shadow-lg shadow-indigo-500/25 transition"
            >
              <Wand2 className="w-4 h-4" />
              <span>任意门</span>
            </button>

            <button
              onClick={handleToggleSfx}
              className="p-2 rounded-2xl bg-slate-950/80 hover:bg-slate-900 border border-white/15 backdrop-blur-md text-slate-200 shadow-lg transition"
              title={sfxOff ? '开启游戏音效' : '静音游戏音效'}
            >
              {sfxOff ? (
                <VolumeX className="w-4 h-4 text-slate-500" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              )}
            </button>

            <button
              onClick={() => setShowSettings(true)}
              className="flex items-center gap-1.5 rounded-2xl bg-slate-950/80 hover:bg-slate-900 border border-white/15 backdrop-blur-md px-3 py-2 text-xs font-semibold text-white shadow-lg transition"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isKeyConfigured ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                }`}
              />
              <Settings className="w-4 h-4 text-slate-200" />
              <span className="hidden sm:inline">
                {isKeyConfigured ? apiConfig.model : '配置 Key'}
              </span>
            </button>
          </div>

          {!activeNpc && !prepScenario && (
            <div className="flex flex-wrap justify-end gap-1.5 max-w-[300px] sm:max-w-md">
              {currentScenarios.map((sc) => {
                const done = completedIds.includes(sc.id);
                return (
                  <button
                    key={sc.id}
                    onClick={() => handleTeleport(sc)}
                    className={`flex items-center gap-1 rounded-xl border backdrop-blur-md px-2.5 py-1.5 text-[11px] font-medium shadow transition ${
                      done
                        ? 'bg-emerald-950/80 border-emerald-400/50 text-emerald-200'
                        : 'bg-slate-950/75 hover:bg-slate-900 border-white/15 text-slate-200'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <MapPin className="w-3.5 h-3.5" style={{ color: sc.themeColor }} />
                    )}
                    <span>{sc.shopNameZh}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 暴击 / XP / COMBO 飘字 VFX */}
      {battlePopup && (
        <div
          key={battlePopup.id}
          className="fixed top-28 left-1/2 z-40 pointer-events-none animate-float-pop"
        >
          <div
            className={`rounded-2xl px-5 py-2.5 shadow-2xl border-2 backdrop-blur-md text-center ${
              battlePopup.isCrit
                ? 'bg-gradient-to-r from-amber-500/95 via-yellow-400/95 to-orange-500/95 border-white text-slate-950'
                : 'bg-slate-950/90 border-emerald-400/70 text-emerald-200'
            }`}
          >
            <div className="text-sm sm:text-base font-black tracking-wide whitespace-nowrap">
              {battlePopup.title}
            </div>
            <div
              className={`text-[11px] font-bold ${
                battlePopup.isCrit ? 'text-slate-900' : 'text-slate-300'
              }`}
            >
              {battlePopup.subtitle}
            </div>
          </div>
        </div>
      )}

      {/* LEVEL UP 升级炫光横幅 */}
      {levelUpBanner && (
        <div className="fixed top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 pointer-events-none">
          <div className="rounded-3xl bg-gradient-to-r from-emerald-500 via-amber-400 to-sky-400 p-[2px] shadow-2xl">
            <div className="rounded-3xl bg-slate-950/95 px-7 py-5 text-center space-y-1">
              <div className="inline-flex items-center gap-1.5 text-amber-300 font-black text-xs tracking-widest uppercase">
                <Trophy className="w-4 h-4" />
                LEVEL UP! 等级提升
              </div>
              <div className="text-2xl font-black text-white">
                Lv.{levelUpBanner.level} · {levelUpBanner.titleZh}
              </div>
              <div className="text-xs text-emerald-300">
                小镇居民对你的英语越来越刮目相看了！
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 顶部 Toast */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 pointer-events-none px-4 w-full max-w-md flex justify-center">
          <div className="rounded-full bg-slate-950/90 border border-emerald-400/45 px-4 py-2 text-xs font-semibold text-emerald-200 shadow-xl backdrop-blur-md flex items-center gap-1.5 text-center">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{toast}</span>
          </div>
        </div>
      )}

      {/* 逛街时点击柜台 3D 实物弹出的「立体词卡」 */}
      {inspectedProp && !activeNpc && !prepScenario && (
        <div className="fixed bottom-32 sm:bottom-28 left-1/2 -translate-x-1/2 z-20 w-[90%] max-w-sm">
          <div className="rounded-2xl bg-slate-950/90 border-2 border-amber-400/60 backdrop-blur-xl p-4 shadow-2xl space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  3D 柜台实物 · 点击学词
                </div>
                <div className="text-lg font-extrabold text-white mt-0.5 flex items-center gap-2">
                  <span>{inspectedProp.nameEn}</span>
                  {inspectedProp.price && (
                    <span className="text-sm text-emerald-400">
                      ${inspectedProp.price.toFixed(2)}
                    </span>
                  )}
                </div>
                <div className="text-xs text-sky-300">{inspectedProp.nameZh}</div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => speakEnglish(inspectedProp.nameEn, apiConfig.speechRate)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400"
                  title="听发音"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setInspectedProp(null)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2 text-xs text-slate-300 flex items-center justify-between gap-2">
              <span>💬 {inspectedProp.sampleAskEn}</span>
              <button
                onClick={() => speakEnglish(inspectedProp.sampleAskEn, apiConfig.speechRate)}
                className="text-emerald-400 hover:text-emerald-300 shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              onClick={() => {
                const sc = ALL_BUILT_IN_SCENARIOS.find(
                  (s) => s.id === inspectedProp.scenarioId
                );
                if (sc) {
                  setPointedProp(inspectedProp);
                  setInspectedProp(null);
                  enterScenarioEntry(sc);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold shadow"
            >
              👉 指着这个去沟通讨论
            </button>
          </div>
        </div>
      )}

      {/* 靠近 NPC 交互提示 */}
      {nearbyNpc && !isAnyModalOpen && (
        <div className="fixed bottom-28 sm:bottom-10 left-1/2 -translate-x-1/2 z-20">
          <button
            onClick={() => enterScenarioEntry(nearbyNpc)}
            className="flex items-center gap-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 transition px-5 py-3 text-slate-950 font-extrabold shadow-2xl shadow-emerald-500/35 border-2 border-white/60"
          >
            <MessageCircle className="w-5 h-5" />
            <div className="text-left leading-tight">
              <div className="text-xs opacity-80">
                {nearbyNpc.shopName} ·{' '}
                {completedIds.includes(nearbyNpc.id)
                  ? '已点亮'
                  : '领委托 + 3 张技能牌'}
              </div>
              <div className="text-sm">
                和 {nearbyNpc.npcName}（{nearbyNpc.roleTitleZh}）开口对话
              </div>
            </div>
          </button>
        </div>
      )}

      {/* 左下角触控摇杆 */}
      {!isAnyModalOpen && (
        <div className="fixed bottom-5 left-5 z-20 flex flex-col items-start gap-1.5">
          <VirtualJoystick
            onMove={(x, y) => controllerRef.current?.setJoystick(x, y)}
          />
          <span className="text-[10px] text-white/90 bg-slate-950/45 px-2 py-0.5 rounded-md backdrop-blur-sm">
            拖动摇杆走动 · 滑屏转视角
          </span>
        </div>
      )}

      {/* 进店前 20 秒「委托便签 + 一键回声带读技能牌」 */}
      {prepScenario && (
        <PreMissionPrepModal
          scenario={prepScenario}
          speechRate={apiConfig.speechRate}
          memoryFacts={campaignMemoryFacts}
          onStartDialogue={() => handleStartFromPrep(prepScenario)}
          onClose={() => setPrepScenario(null)}
        />
      )}

      {/* 对话面板 */}
      {activeNpc && (
        <DialoguePanel
          scenario={activeNpc}
          messages={histories[activeNpc.id] ?? []}
          currentStepIndex={stepIndices[activeNpc.id] ?? 0}
          usedSkillIds={usedSkillsMap[activeNpc.id] ?? []}
          pointedProp={pointedProp}
          vibePercent={vibeMap[activeNpc.id] ?? 15}
          comboCount={comboCount}
          masteredStage={progress.stageMastery?.[activeNpc.id] ?? 0}
          posAnchor={posAnchor}
          loading={loading}
          errorText={errorText}
          apiConfig={apiConfig}
          isCompleted={completedIds.includes(activeNpc.id)}
          walletBalance={walletBalance}
          onPointProp={(p) => {
            if (p) playPropPop();
            setPointedProp(p);
          }}
          onNpcSpeakingChange={(speaking) => {
            controllerRef.current?.setNpcSpeaking(activeNpc.id, speaking);
          }}
          onChangeStage={handleChangeStage}
          onToggleHandsFree={handleToggleHandsFree}
          onToggleDelayedSubtitles={handleToggleDelayedSubtitles}
          onSendUserText={handleSendUserText}
          onPayOrder={handlePayOrder}
          onOpenDebrief={() =>
            triggerDebrief(activeNpc, histories[activeNpc.id] ?? [])
          }
          onOpenPrepBrief={() => {
            const sc = activeNpc;
            setActiveNpc(null);
            setPrepScenario(sc);
          }}
          onResetConversation={handleResetConversation}
          onOpenSettings={() => setShowSettings(true)}
          onClose={() => {
            setActiveNpc(null);
            setPointedProp(null);
          }}
        />
      )}

      {/* 战后口语复盘弹窗 */}
      {debriefScenario && (
        <DebriefModal
          scenario={debriefScenario}
          nextScenario={nextScenarioForDebrief}
          currentStage={apiConfig.learningStage}
          report={debriefReport}
          loading={debriefLoading}
          speechRate={apiConfig.speechRate}
          onRetryNextStage={handleRetryNextStage}
          onGoNextShop={handleGoNextShopFromDebrief}
          onClose={() => {
            setDebriefScenario(null);
            setActiveNpc(null);
            setPointedProp(null);
          }}
        />
      )}

      {/* 任意门 */}
      {showAnywhereDoor && (
        <AnywhereDoorModal
          apiConfig={apiConfig}
          onScenarioGenerated={handleCustomScenarioGenerated}
          onClose={() => setShowAnywhereDoor(false)}
        />
      )}

      {/* 战利品背包 */}
      {showInventory && (
        <InventoryModal
          items={progress.inventory}
          speechRate={apiConfig.speechRate}
          onClose={() => setShowInventory(false)}
        />
      )}

      {/* 记忆墙 */}
      {showMemoryWall && (
        <TownMemoryModal
          memory={townMemory}
          speechRate={apiConfig.speechRate}
          onAddManualFact={(text) => {
            setTownMemory((prev) => addTownMemoryFacts(prev, [text], '我的设定'));
            showToast('🧠 已写入小镇共享记忆，所有 NPC 现在都会记得这条信息！');
          }}
          onRemoveFact={(id) =>
            setTownMemory((prev) => removeTownMemoryFact(prev, id))
          }
          onClose={() => setShowMemoryWall(false)}
        />
      )}

      {/* API 设置 */}
      {showSettings && (
        <SettingsModal
          config={apiConfig}
          onSave={handleSaveConfig}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
