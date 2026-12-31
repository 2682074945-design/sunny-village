import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  Award,
  BookOpen,
  CheckCircle2,
  Coins,
  Coffee,
  Compass,
  Croissant,
  Film,
  Languages,
  Menu,
  MessageCircle,
  Mic,
  RotateCcw,
  ScrollText,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Sprout,
  Star,
  Store,
  Trees,
  TrendingUp,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  applyFarmChatPerk,
  applyNegotiatedDiscount,
  applySmallTalkPerk,
  awardDebriefBonus,
  awardNaturalEnglishTip,
  BusinessState,
  buyIngredientCart,
  buyShopUpgrade,
  CartItem,
  checkRecipeStock,
  claimTutorialReward,
  CraftedDrink,
  createShowcaseBusinessState,
  CropId,
  CROPS,
  DrinkId,
  DRINK_RECIPES,
  DrinkTemp,
  EntrepreneurZone,
  getDrinkSellingPrice,
  getMarketUnitPrice,
  grantQuestReward,
  harvestPlot,
  IngredientId,
  INGREDIENTS,
  loadBusinessState,
  packDeliveryLatte,
  resetBusinessState,
  roundMoney,
  saveBusinessState,
  serveCraftedDrink,
  SHOP_UPGRADES,
  sowPlot,
  SugarLevel,
  tickFarmPlots,
  unlockVillageArea,
  VILLAGE_EXPANSIONS,
  waterPlot,
} from '../engine/businessEngine';
import {
  addBagItems,
  getPrimaryActiveQuest,
  loadQuestState,
  QuestProgressState,
  removeBagItems,
  resetQuestState,
  saveQuestState,
  setQuestStatus,
  VILLAGE_QUESTS,
} from '../engine/questEngine';
import {
  LANGUAGE_SKILLS,
  LanguageSkillId,
  LearningTrackerState,
  loadLearningState,
  recordSkillAttempt,
  resetLearningState,
} from '../engine/learningTracker';
import {
  appendVillageMemory,
  CustomerOrderEvent,
  FARM_CHAT_INTRO,
  generateNextCustomerEvent,
  loadVillageMemory,
  SMALL_TALK_TOPICS,
} from '../data/entrepreneurWorld';
import {
  DialogueAnchors,
  EntrepreneurSceneController,
  NearbyTarget,
  VillageNpcId,
  WorldTreasureId,
} from '../scene/EntrepreneurScene';
import {
  EntrepreneurChatMsg,
  sendCustomerServiceTurn,
  sendFarmChatTurn,
  sendMarketNegotiationTurn,
  sendSmallTalkTurn,
  sendSpecialNpcTurn,
  SpokenLogEntry,
} from '../services/entrepreneurLlm';
import {
  playCatMeow,
  playCoffeeAction,
  playCoinClink,
  playCritHit,
  playDayComplete,
  playDoorChime,
  playHarvestPop,
  playLevelUp,
  playPropPop,
  playStepDing,
  playWaterSplash,
  playWoodChop,
} from '../services/sfx';
import { prefetchTts, speakEnglish, stopSpeaking } from '../services/speech';
import { ApiConfig, CampaignId, NpcActionType, NpcMoodType } from '../types';
import { VirtualJoystick } from './VirtualJoystick';
import { DialogueHintData, VillageDialogueBar } from './VillageDialogueBar';
import { DailyLedgerStats, DaySummaryModal } from './DaySummaryModal';
import { MochiDebriefModal } from './MochiDebriefModal';
import { VoiceSettingsModal } from './VoiceSettingsModal';
import { QuestBagModal } from './QuestBagModal';

interface Props {
  apiConfig: ApiConfig;
  sfxOff: boolean;
  onToggleSfx: () => void;
  onOpenSettings: () => void;
  onSwitchToLegacyCampaign: (campaignId: CampaignId) => void;
}

const CRAFT_STEPS = [
  { verbEn: 'Grind', verbZh: '磨豆' },
  { verbEn: 'Pour', verbZh: '倒液' },
  { verbEn: 'Steam / Ice', verbZh: '奶泡/加冰' },
] as const;

export const EntrepreneurMode: React.FC<Props> = ({
  apiConfig,
  sfxOff,
  onToggleSfx,
  onOpenSettings,
  onSwitchToLegacyCampaign,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<EntrepreneurSceneController | null>(null);

  // Simple English first + optional small Chinese assist toggle
  const [bilingual, setBilingual] = useState(true);

  const [currentZone, setCurrentZone] = useState<EntrepreneurZone>('shop');
  const [nearby, setNearby] = useState<NearbyTarget>({ kind: 'npc', npcId: 'customer' });
  const [activeNpc, setActiveNpc] = useState<VillageNpcId | null>(null);

  const [business, setBusiness] = useState<BusinessState>(loadBusinessState);
  const [questState, setQuestState] = useState<QuestProgressState>(loadQuestState);
  const [learning, setLearning] = useState<LearningTrackerState>(loadLearningState);
  const [villageMemory, setVillageMemory] = useState<string[]>(loadVillageMemory);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  // 4-step playable onboarding (0..3, 4 = done)
  const [tutorialStep, setTutorialStep] = useState<number>(() =>
    loadBusinessState().tutorialDone ? 4 : 0
  );

  // Farm state
  const [selectedCrop, setSelectedCrop] = useState<CropId>('coffee_beans');
  const [rosePerkClaimed, setRosePerkClaimed] = useState(false);
  const [roseHistory, setRoseHistory] = useState<EntrepreneurChatMsg[]>([
    {
      id: 'rose-open',
      sender: 'npc',
      textEn: FARM_CHAT_INTRO.openingEn,
      textZh: FARM_CHAT_INTRO.openingZh,
    },
  ]);

  // Square Small Talk (Leo)
  const [leoTopicIdx, setLeoTopicIdx] = useState(0);
  const [leoPerkClaimed, setLeoPerkClaimed] = useState(false);
  const [leoHistory, setLeoHistory] = useState<EntrepreneurChatMsg[]>([
    {
      id: 'leo-open-0',
      sender: 'npc',
      textEn: SMALL_TALK_TOPICS[0].openingEn,
      textZh: SMALL_TALK_TOPICS[0].openingZh,
    },
  ]);

  // New Zone NPCs: Mia (Bakery), Emma (Food Blogger), Captain Gus (Lakeside Pier)
  const [miaHistory, setMiaHistory] = useState<EntrepreneurChatMsg[]>([
    {
      id: 'mia-open',
      sender: 'npc',
      textEn:
        'Hello neighbor! Fresh butter croissants just came out! Want to partner with Sunny Brew?',
      textZh: '你好邻居！黄油可颂刚出炉！要不要和你的 Sunny Brew 联名卖甜点套餐呀？',
    },
  ]);
  const [emmaHistory, setEmmaHistory] = useState<EntrepreneurChatMsg[]>([
    {
      id: 'emma-open',
      sender: 'npc',
      textEn:
        'Ooh hi! I am Emma, a food blogger! Tell me about your coffee shop—I love supporting local founders!',
      textZh: '哇你好！我是美食探店博主 Emma！快跟我聊聊你的咖啡馆故事，我最喜欢赞助用心创业的老板啦！',
    },
  ]);
  const [gusHistory, setGusHistory] = useState<EntrepreneurChatMsg[]>([
    {
      id: 'gus-open',
      sender: 'npc',
      textEn:
        'Ahoy friend! Love the breeze on Sunny Lake! Tell me—where in the world would you love to travel someday?',
      textZh: '你好呀老伙计！湖风真舒服！跟我聊聊——你将来最想去世界上的哪里旅行呀？',
    },
  ]);

  // Market (Ben) — Speech-first multi-item shopping cart!
  const [inspectedCrate, setInspectedCrate] = useState<IngredientId | null>(null);
  const [marketCart, setMarketCart] = useState<CartItem[]>([]);
  const [benHistory, setBenHistory] = useState<EntrepreneurChatMsg[]>(() => [
    {
      id: 'ben-open',
      sender: 'npc',
      textEn: `Welcome boss! ${loadBusinessState().activeMarketEvent.negotiationHookEn} What do you want to buy today?`,
      textZh: `欢迎老板！${loadBusinessState().activeMarketEvent.negotiationHookZh} 今天想买点什么？`,
    },
  ]);

  // Shop (Boss POV)
  const [customerEvent, setCustomerEvent] = useState<CustomerOrderEvent>(() =>
    generateNextCustomerEvent(loadBusinessState(), loadLearningState())
  );
  const [agreedOrder, setAgreedOrder] = useState<CraftedDrink>(
    () => customerEvent.requestedDrink
  );
  const [orderConfirmed, setOrderConfirmed] = useState(false);
  const [customerMoodBonus, setCustomerMoodBonus] = useState(0);
  const [customerHistory, setCustomerHistory] = useState<EntrepreneurChatMsg[]>(() => [
    {
      id: 'cust-open',
      sender: 'npc',
      textEn: customerEvent.openingEn,
      textZh: customerEvent.openingZh,
    },
  ]);

  // Espresso Bar crafting
  const [craftDrinkId, setCraftDrinkId] = useState<DrinkId>(
    () => customerEvent.requestedDrink.drinkId
  );
  const [craftTemp, setCraftTemp] = useState<DrinkTemp>(
    () => customerEvent.requestedDrink.temp
  );
  const [craftSugar, setCraftSugar] = useState<SugarLevel>(
    () => customerEvent.requestedDrink.sugar
  );
  const [craftProgress, setCraftProgress] = useState<number>(0);

  // Shared dialogue / modal state
  const [isSending, setIsSending] = useState(false);
  const [gentleTip, setGentleTip] = useState<{ en: string; zh: string } | null>(null);
  const [showUpgradesModal, setShowUpgradesModal] = useState(false);
  const [showLearningModal, setShowLearningModal] = useState(false);
  const [showMochiDebrief, setShowMochiDebrief] = useState(false);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [showQuestBag, setShowQuestBag] = useState(false);
  const [showGameMenu, setShowGameMenu] = useState(false);
  const [cleanRecordMode, setCleanRecordMode] = useState(false);
  const [showcaseMode, setShowcaseMode] = useState(false);
  const preShowcaseBackupRef = useRef<BusinessState | null>(null);
  const [dialogueAnchors, setDialogueAnchors] = useState<DialogueAnchors | null>(null);
  const [pendingExpansion, setPendingExpansion] = useState<
    'farm' | 'square' | 'bakery' | 'pier' | null
  >(null);
  const [spokenLogs, setSpokenLogs] = useState<SpokenLogEntry[]>([]);

  const [toast, setToast] = useState<string | null>(null);
  const [coinPopup, setCoinPopup] = useState<string | null>(null);
  const [critBanner, setCritBanner] = useState<string | null>(null);
  const [daySummary, setDaySummary] = useState<DailyLedgerStats | null>(null);
  const [dailyTracker, setDailyTracker] = useState<{
    cupsServed: number;
    revenue: number;
    expenses: number;
    naturalEnglishTips: number;
    bestSpokenEn: string | null;
    upgradeTipEn: string | null;
    upgradeTipZh: string | null;
  }>({
    cupsServed: 0,
    revenue: 0,
    expenses: 0,
    naturalEnglishTips: 0,
    bestSpokenEn: null,
    upgradeTipEn: null,
    upgradeTipZh: null,
  });

  const businessRef = useRef(business);
  businessRef.current = business;
  const selectedCropRef = useRef(selectedCrop);
  selectedCropRef.current = selectedCrop;
  const nearbyRef = useRef<NearbyTarget>(nearby);
  nearbyRef.current = nearby;
  const activeNpcRef = useRef<VillageNpcId | null>(activeNpc);
  activeNpcRef.current = activeNpc;
  // History refs prevent ANY stale-closure overwrites when sending/receiving replies!
  const benHistRef = useRef(benHistory);
  benHistRef.current = benHistory;
  const custHistRef = useRef(customerHistory);
  custHistRef.current = customerHistory;
  const roseHistRef = useRef(roseHistory);
  roseHistRef.current = roseHistory;
  const leoHistRef = useRef(leoHistory);
  leoHistRef.current = leoHistory;
  const miaHistRef = useRef(miaHistory);
  miaHistRef.current = miaHistory;
  const emmaHistRef = useRef(emmaHistory);
  emmaHistRef.current = emmaHistory;
  const gusHistRef = useRef(gusHistory);
  gusHistRef.current = gusHistory;
  const questRef = useRef(questState);
  questRef.current = questState;
  // 暂存 NPC 动作表情，等到语音真正开始播放（audio.onplay）那一毫秒同步触发！
  const pendingNpcReactionRef = useRef<{
    npc: VillageNpcId;
    action: NpcActionType;
    mood: NpcMoodType;
  } | null>(null);

  // 启动时静默预热核心开场语音与神经语音连接池，首轮开聊 0ms 秒出声！
  useEffect(() => {
    const t = window.setTimeout(() => {
      prefetchTts(customerEvent.openingEn, apiConfig.speechRate, 'customer');
      prefetchTts(SMALL_TALK_TOPICS[0].openingEn, apiConfig.speechRate, 'leo');
      prefetchTts(benHistory[0]?.textEn || '', apiConfig.speechRate, 'ben');
    }, 600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  };

  const triggerCoinPopup = (text: string) => {
    setCoinPopup(text);
    window.setTimeout(() => {
      setCoinPopup((prev) => (prev === text ? null : prev));
    }, 2000);
  };

  const triggerEnglishCrit = (spokenText: string) => {
    const res = awardNaturalEnglishTip(businessRef.current);
    commitBusiness(res.state);
    playCritHit();
    setCritBanner('✨ Natural English! +$1.5 Tip');
    window.setTimeout(() => {
      setCritBanner((prev) =>
        prev === '✨ Natural English! +$1.5 Tip' ? null : prev
      );
    }, 2200);
    setDailyTracker((prev) => ({
      ...prev,
      revenue: roundMoney(prev.revenue + 1.5),
      naturalEnglishTips: roundMoney(prev.naturalEnglishTips + 1.5),
      bestSpokenEn:
        !prev.bestSpokenEn || spokenText.length > prev.bestSpokenEn.length
          ? spokenText
          : prev.bestSpokenEn,
    }));
  };

  const commitBusiness = (next: BusinessState) => {
    setBusiness(next);
    saveBusinessState(next);
    sceneRef.current?.syncBusinessState(next);
  };

  const openNpcTalk = (npcId: VillageNpcId) => {
    setInspectedCrate(null);
    setGentleTip(null);
    setActiveNpc(npcId);
    sceneRef.current?.setFocusNpc(npcId);
  };

  const closeNpcTalk = () => {
    setActiveNpc(null);
    sceneRef.current?.setFocusNpc(null);
  };

  // Initialize First-Person Walkable 3D Village
  useEffect(() => {
    if (!mountRef.current) return;
    const ctrl = new EntrepreneurSceneController(mountRef.current, {
      onPlotClick: (plotId) => handlePlotInteract(plotId),
      onCrateClick: (ingId) => {
        playPropPop();
        setInspectedCrate(ingId);
      },
      onNpcClick: (npcId) => openNpcTalk(npcId),
      onExpansionSignClick: (areaId) => {
        playPropPop();
        setPendingExpansion(areaId);
      },
      onTreasureClick: (tid: WorldTreasureId) => {
        handlePickWorldTreasure(tid);
      },
      onMochiClick: () => {
        playCatMeow();
        sceneRef.current?.triggerMochiReaction('💕', '#f472b6');
        setActiveNpc(null);
        sceneRef.current?.setFocusNpc(null);
        setShowMochiDebrief(true);
      },
      onNearbyChange: (t) => setNearby(t),
      onZoneChange: (z) => {
        setCurrentZone(z);
        if (z !== 'market') setInspectedCrate(null);
      },
      onDialogueAnchorsUpdate: (anchors) => setDialogueAnchors(anchors),
    });
    sceneRef.current = ctrl;
    ctrl.syncBusinessState(businessRef.current);
    ctrl.syncQuestTreasures(questRef.current.pickedWorldItems);
    ctrl.setCustomerPersona(customerEvent.customer);

    return () => {
      stopSpeaking();
      ctrl.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lock walking controls when talking or modal is open; press E to talk to nearby NPC!
  const anyModalOpen = Boolean(
    activeNpc ||
      showUpgradesModal ||
      showLearningModal ||
      showMochiDebrief ||
      showVoiceSettings ||
      showQuestBag ||
      pendingExpansion ||
      daySummary
  );
  useEffect(() => {
    sceneRef.current?.setControlsLocked(anyModalOpen);
  }, [anyModalOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && activeNpcRef.current) {
        closeNpcTalk();
        return;
      }
      if (e.code === 'KeyE' && !activeNpcRef.current) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        const n = nearbyRef.current;
        if (n && n.kind === 'npc') {
          openNpcTalk(n.npcId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Update 3D golden tutorial beacon target
  useEffect(() => {
    const map: Record<number, 'customer' | 'farm' | 'ben' | null> = {
      0: 'customer',
      1: 'customer',
      2: 'ben',
      3: 'farm',
      4: null,
    };
    sceneRef.current?.setTutorialTarget(map[tutorialStep] ?? null);
  }, [tutorialStep]);

  // Real-time 1s farm clock (only trigger React tick when crops are actually growing!)
  useEffect(() => {
    const id = window.setInterval(() => {
      const cur = businessRef.current;
      const hasGrowing = cur.plots.some((p) => p.stage === 'watered');
      if (!hasGrowing) return;
      const now = Date.now();
      setNowTick(now);
      const ticked = tickFarmPlots(cur, now);
      if (ticked.changed) {
        commitBusiness(ticked.state);
        playStepDing();
        showToast(
          bilingual
            ? '🌱 Crops ready at Sunny Farm! (农场作物熟啦，快去收获)'
            : '🌱 Crops ready at Sunny Farm!'
        );
      } else {
        sceneRef.current?.syncBusinessState(cur);
      }
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bilingual]);

  // Complete onboarding helper
  const finishTutorial = () => {
    if (tutorialStep >= 4) return;
    setTutorialStep(4);
    const rewarded = claimTutorialReward(businessRef.current);
    commitBusiness(rewarded);
    playLevelUp();
    triggerCoinPopup('+$5.0 Bonus!');
    showToast(
      bilingual
        ? '🎉 Welcome to Sunny Village! +$5.0 Grand Opening Bonus! (新手引导完成)'
        : '🎉 Welcome to Sunny Village! +$5.0 Opening Bonus!'
    );
  };

  // Farm plot click handler
  const handlePlotInteract = (plotId: number) => {
    const cur = businessRef.current;
    const plot = cur.plots.find((p) => p.id === plotId);
    if (!plot) return;

    if (plot.stage === 'empty') {
      const cropId = selectedCropRef.current;
      const res = sowPlot(cur, plotId, cropId);
      if (!res.ok) {
        showToast(res.errorZh || 'Not enough coins');
        return;
      }
      commitBusiness(res.state);
      setDailyTracker((p) => ({
        ...p,
        expenses: roundMoney(p.expenses + CROPS[cropId].seedCost),
      }));
      playStepDing();
      sceneRef.current?.triggerPlotBurst(plotId, 0xfacc15);
      showToast(`🌱 Sowed ${CROPS[cropId].nameEn} (-$${CROPS[cropId].seedCost})`);
      return;
    }

    if (plot.stage === 'sown') {
      const res = waterPlot(cur, plotId);
      if (!res.ok) return;
      commitBusiness(res.state);
      playWaterSplash();
      sceneRef.current?.triggerPlotBurst(plotId, 0x38bdf8);
      const sec = Math.round(CROPS[plot.cropId!].growthMs / 1000);
      showToast(`💧 Watered! Ready in ~${sec}s (chat with Rose for a speed boost!)`);
      return;
    }

    if (plot.stage === 'ready') {
      const res = harvestPlot(cur, plotId);
      if (!res.ok || !res.data) return;
      commitBusiness(res.state);
      playHarvestPop();
      sceneRef.current?.triggerPlotBurst(plotId, 0x22c55e);
      const ing = INGREDIENTS[res.data.ingredientId];
      showToast(`🌾 Harvested +${res.data.amount} ${ing.emoji} ${ing.nameEn}!`);
      if (tutorialStep === 2) {
        setTutorialStep(3);
      }
      return;
    }

    if (plot.stage === 'watered' && plot.readyAt) {
      const left = Math.max(1, Math.ceil((plot.readyAt - Date.now()) / 1000));
      showToast(`⏳ Growing... ${left}s left`);
    }
  };

  // 捡起 3D 发光地面寻宝物件（Leo 丢失的眼镜 / 老船长的罗盘）
  const handlePickWorldTreasure = (tid: WorldTreasureId) => {
    const curQ = questRef.current;
    if (curQ.pickedWorldItems.includes(tid)) return;
    playHarvestPop();
    const updatedPicked = [...curQ.pickedWorldItems, tid];
    const nextQ: QuestProgressState = {
      ...addBagItems(curQ, [tid]),
      pickedWorldItems: updatedPicked,
    };
    saveQuestState(nextQ);
    setQuestState(nextQ);
    sceneRef.current?.syncQuestTreasures(updatedPicked);
    showToast(
      tid === 'lost_glasses'
        ? '👓 捡到了 Leo 丢失的眼镜！快还给喷泉广场的 Leo 换烘焙坊钥匙！'
        : '🧭 捡到了老船长的黄铜罗盘！快带去码头还给 Captain Gus！'
    );
  };

  // 打包一杯热拿铁作为给 Ben 的跑腿任务包裹
  const handlePackLatteForBen = () => {
    const res = packDeliveryLatte(businessRef.current);
    if (!res.ok) {
      showToast(res.errorZh || '原料不足');
      return;
    }
    commitBusiness(res.state);
    playCoffeeAction();
    setQuestState((prev) => addBagItems(prev, ['hot_latte_parcel']));
    showToast('☕ 已打包热拿铁！快带去北边市场交给 Uncle Ben 换 $12 & 🔑 农场钥匙！');
  };

  // 交付跑腿任务 1：把热拿铁交给 Uncle Ben -> +$12 & 🔑 Rusty Farm Key!
  const handleDeliverLatteToBen = () => {
    if (!questState.bag.includes('hot_latte_parcel')) return;
    const rewarded = grantQuestReward(businessRef.current, { coins: 12, reputation: 6 });
    commitBusiness(rewarded);
    setQuestState((prev) => {
      let n = removeBagItems(prev, ['hot_latte_parcel']);
      n = addBagItems(n, ['farm_key']);
      return setQuestStatus(n, 'q1_ben_latte', 'completed');
    });
    playLevelUp();
    triggerCoinPopup('+$12 & 🔑 Farm Key!');
    sceneRef.current?.triggerActorReaction('ben', 'jump_happy', 'love');
    showToast('🎉 Ben 开心极了！获得 $12 与 🔑 农场钥匙（现在可免费开拓西边农场！）');
  };

  // 交付跑腿任务 2：把 Rose 的浆果篮交给 Leo -> +$10 & 📜 Secret Honey Latte Recipe!
  const handleDeliverBasketToLeo = () => {
    if (!questState.bag.includes('berry_basket')) return;
    const rewarded = grantQuestReward(businessRef.current, {
      coins: 10,
      reputation: 6,
      unlockHoneyRecipe: true,
    });
    commitBusiness(rewarded);
    setQuestState((prev) => {
      let n = removeBagItems(prev, ['berry_basket']);
      n = addBagItems(n, ['honey_recipe']);
      return setQuestStatus(n, 'q2_rose_basket', 'completed');
    });
    playLevelUp();
    triggerCoinPopup('+$10 & 📜 Honey Recipe!');
    sceneRef.current?.triggerActorReaction('leo', 'jump_happy', 'love');
    showToast('🎉 任务完成！获得 $10 + 解锁隐藏秘方「🍯 Honey Latte ($12/杯)」！');
  };

  // 交付寻宝任务 3：把眼镜还给 Leo -> +$12 & 🔑 Bakery Gate Key!
  const handleReturnGlassesToLeo = () => {
    if (!questState.bag.includes('lost_glasses')) return;
    const rewarded = grantQuestReward(businessRef.current, { coins: 12, reputation: 6 });
    commitBusiness(rewarded);
    setQuestState((prev) => {
      let n = removeBagItems(prev, ['lost_glasses']);
      n = addBagItems(n, ['bakery_key']);
      return setQuestStatus(n, 'q3_leo_glasses', 'completed');
    });
    playLevelUp();
    triggerCoinPopup('+$12 & 🔑 Bakery Key!');
    sceneRef.current?.triggerActorReaction('leo', 'jump_happy', 'love');
    showToast('🎉 Leo 激动坏了！获得 $12 & 🔑 烘焙坊钥匙（可免费开拓东边 Mia 烘焙坊！）');
  };

  // 一步一步砍树开拓新区域（支持花金币 或 用对应任务钥匙免费解锁！）
  const handleUnlockArea = (areaId: 'farm' | 'square' | 'bakery' | 'pier') => {
    const spec = VILLAGE_EXPANSIONS.find((e) => e.areaId === areaId);
    const hasKey = Boolean(spec?.keyItemId && questRef.current.bag.includes(spec.keyItemId));
    const res = unlockVillageArea(businessRef.current, areaId, hasKey);
    if (!res.ok || !res.data) {
      showToast(res.errorZh || 'Not enough coins yet!');
      return;
    }
    commitBusiness(res.state);
    if (hasKey && spec?.keyItemId) {
      setQuestState((prev) => removeBagItems(prev, [spec.keyItemId!]));
    }
    if (res.data.paidCost > 0) {
      setDailyTracker((p) => ({
        ...p,
        expenses: roundMoney(p.expenses + res.data!.paidCost),
      }));
    }
    setPendingExpansion(null);
    playWoodChop();
    sceneRef.current?.triggerExpansionBurst(areaId);
    sceneRef.current?.syncQuestTreasures(questRef.current.pickedWorldItems);
    sceneRef.current?.walkToZone(areaId);
    showToast(
      hasKey
        ? `🔑 用钥匙免费开拓成功！${res.data.spec.titleZh}（口碑 +5）`
        : `🪓 开拓成功！${res.data.spec.titleZh}（口碑 +5）`
    );
    if (areaId === 'farm' && tutorialStep === 3) {
      finishTutorial();
    }
  };

  // Market deterministic multi-item cart payment!
  const handleConfirmMarketCart = () => {
    if (marketCart.length === 0) return;
    const res = buyIngredientCart(businessRef.current, marketCart);
    if (!res.ok || !res.data) {
      showToast(res.errorZh || 'Not enough coins');
      return;
    }
    commitBusiness(res.state);
    setDailyTracker((p) => ({
      ...p,
      expenses: roundMoney(p.expenses + res.data!.totalCost),
    }));
    playCoinClink();
    const summary = marketCart
      .map((it) => `${it.quantity}×${INGREDIENTS[it.ingredientId].nameEn.split(' ')[0]}`)
      .join(' + ');
    const saveText = res.data.saved > 0 ? ` (Saved $${res.data.saved.toFixed(1)}!)` : '';
    showToast(`🧺 Bought ${summary} (-$${res.data.totalCost.toFixed(1)})${saveText}`);
    setMarketCart([]);
    sceneRef.current?.triggerActorReaction('ben', 'jump_happy', 'love');
    if (tutorialStep === 2) {
      setTutorialStep(3);
    }
  };

  // Espresso Bar crafting (Grind -> Pour -> Steam/Ice -> Serve)
  const handleCraftStepClick = () => {
    const stock = checkRecipeStock(business, craftDrinkId);
    if (!stock.canCraft) {
      const missingEn = stock.missing.map((m) => INGREDIENTS[m].nameEn).join(', ');
      showToast(`⚠️ Out of ${missingEn}! Visit Farm/Market or suggest a substitute.`);
      return;
    }

    if (craftProgress < 3) {
      const nextStep = craftProgress + 1;
      setCraftProgress(nextStep);
      playCoffeeAction();
      sceneRef.current?.updateCraftStage(nextStep, craftDrinkId, craftTemp === 'iced');
      return;
    }

    const crafted: CraftedDrink = {
      drinkId: craftDrinkId,
      temp: craftTemp,
      sugar: craftSugar,
    };
    const res = serveCraftedDrink(business, crafted, agreedOrder, customerMoodBonus);
    if (!res.ok || !res.data) {
      showToast(res.errorZh || 'Cannot serve drink');
      return;
    }

    commitBusiness(res.state);
    setCraftProgress(0);

    if (res.data.matchQuality === 'wrong') {
      sceneRef.current?.showCounterCup(null);
      sceneRef.current?.triggerActorReaction('customer', 'think', 'thinking');
      showToast(`😅 Wrong drink! ${res.data.summaryZh}`);
      return;
    }

    playCoinClink();
    sceneRef.current?.celebrateServe(
      crafted.drinkId,
      crafted.temp === 'iced',
      res.data.matchQuality === 'perfect'
    );
    triggerCoinPopup(`+$${res.data.earnedCoins.toFixed(1)}`);
    showToast(`☕ Served! +$${res.data.earnedCoins.toFixed(1)}`);
    if (activeNpc === 'customer') closeNpcTalk();
    if (tutorialStep <= 1) setTutorialStep(2);

    const nextCupsToday = dailyTracker.cupsServed + 1;
    const updatedDaily = {
      ...dailyTracker,
      cupsServed: nextCupsToday,
      revenue: roundMoney(dailyTracker.revenue + res.data.earnedCoins),
    };
    setDailyTracker(updatedDaily);
    sceneRef.current?.setDayProgress(nextCupsToday);

    // Every 3 cups closes the business day with the Cash Register & Speaking Recap Modal!
    const latestBusiness = res.state;
    const prevCustomerId = customerEvent.customer.id;
    if (nextCupsToday >= 3) {
      window.setTimeout(() => {
        playDayComplete();
        setDaySummary({
          dayCompleted: Math.max(1, latestBusiness.day - 1),
          ...updatedDaily,
        });
      }, 1550);
      return;
    }

    // Otherwise next customer walks through the shop door with a doorbell chime!
    window.setTimeout(() => {
      const nextEvt = generateNextCustomerEvent(
        latestBusiness,
        learning,
        prevCustomerId
      );
      setCustomerEvent(nextEvt);
      setAgreedOrder(nextEvt.requestedDrink);
      setCraftDrinkId(nextEvt.requestedDrink.drinkId);
      setCraftTemp(nextEvt.requestedDrink.temp);
      setCraftSugar(nextEvt.requestedDrink.sugar);
      setOrderConfirmed(false);
      setCustomerMoodBonus(0);
      setCustomerHistory([
        {
          id: `${nextEvt.eventId}-open`,
          sender: 'npc',
          textEn: nextEvt.openingEn,
          textZh: nextEvt.openingZh,
        },
      ]);
      playDoorChime();
      sceneRef.current?.setCustomerPersona(nextEvt.customer, true);
    }, 1950);
  };

  // Start the next morning after closing the End-of-Day Ledger
  const handleStartNextDay = () => {
    setDaySummary(null);
    setDailyTracker({
      cupsServed: 0,
      revenue: 0,
      expenses: 0,
      naturalEnglishTips: 0,
      bestSpokenEn: null,
      upgradeTipEn: null,
      upgradeTipZh: null,
    });
    setRosePerkClaimed(false);
    setLeoPerkClaimed(false);
    sceneRef.current?.setDayProgress(0);
    playDoorChime();

    const nextEvt = generateNextCustomerEvent(
      businessRef.current,
      learning,
      customerEvent.customer.id
    );
    setCustomerEvent(nextEvt);
    setAgreedOrder(nextEvt.requestedDrink);
    setCraftDrinkId(nextEvt.requestedDrink.drinkId);
    setCraftTemp(nextEvt.requestedDrink.temp);
    setCraftSugar(nextEvt.requestedDrink.sugar);
    setOrderConfirmed(false);
    setCustomerMoodBonus(0);
    setCustomerHistory([
      {
        id: `${nextEvt.eventId}-open`,
        sender: 'npc',
        textEn: nextEvt.openingEn,
        textZh: nextEvt.openingZh,
      },
    ]);
    sceneRef.current?.setCustomerPersona(nextEvt.customer, true);
    showToast(`☀️ Good morning! Day ${businessRef.current.day} is open!`);
  };

  // Unified send handler for ALL 4 Village NPCs (100% functional updaters — NEVER overwrites NPC replies!)
  const handleSendToActiveNpc = async (text: string, usedHelp: boolean) => {
    const npc = activeNpcRef.current;
    if (!npc || isSending) return;
    setIsSending(true);

    const userMsg: EntrepreneurChatMsg = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender: 'user',
      textEn: text,
    };

    try {
      if (npc === 'ben') {
        const snapshot = benHistRef.current;
        setBenHistory((prev) => [...prev, userMsg]);
        const aiRes = await sendMarketNegotiationTurn({
          config: apiConfig,
          business: businessRef.current,
          history: snapshot,
          userText: text,
          pendingItems:
            marketCart.length > 0
              ? marketCart
              : inspectedCrate
              ? [{ ingredientId: inspectedCrate, quantity: 2 }]
              : [],
        });
        setBenHistory((prev) => [
          ...prev,
          {
            id: `ben-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: 'npc',
            textEn: aiRes.reply_en,
            textZh: aiRes.reply_zh,
          },
        ]);
        setSpokenLogs((prev) => [
          ...prev.slice(-15),
          { npcName: 'Uncle Ben', userText: text, npcReply: aiRes.reply_en },
        ]);
        pendingNpcReactionRef.current = {
          npc: 'ben',
          action: aiRes.npc_action,
          mood: aiRes.npc_mood,
        };

        if (aiRes.negotiation_outcome !== 'none') {
          const disc = applyNegotiatedDiscount(
            businessRef.current,
            aiRes.negotiation_outcome
          );
          commitBusiness(disc.state);
          playStepDing();
        }
        if (aiRes.quote_ready && aiRes.requested_items.length > 0) {
          setMarketCart(aiRes.requested_items);
        }

        const skillId: LanguageSkillId = /fresh|today|quality/.test(text.toLowerCase())
          ? 'ask_freshness_qty'
          : 'ask_price_negotiate';
        setLearning((prev) =>
          recordSkillAttempt(prev, {
            skillId,
            usedHelp,
            succeeded: aiRes.skill_succeeded,
            tipEn: aiRes.gentle_tip_en,
            tipZh: aiRes.gentle_tip_zh,
          })
        );
        if (aiRes.gentle_tip_en) {
          setGentleTip({ en: aiRes.gentle_tip_en, zh: aiRes.gentle_tip_zh || '' });
          setDailyTracker((p) => ({
            ...p,
            upgradeTipEn: aiRes.gentle_tip_en!,
            upgradeTipZh: aiRes.gentle_tip_zh || null,
          }));
        }
        if (aiRes.skill_succeeded && !usedHelp && text.trim().split(/\s+/).length >= 3) {
          triggerEnglishCrit(text);
        }
      } else if (npc === 'customer') {
        const snapshot = custHistRef.current;
        setCustomerHistory((prev) => [...prev, userMsg]);
        const aiRes = await sendCustomerServiceTurn({
          config: apiConfig,
          business: businessRef.current,
          event: customerEvent,
          history: snapshot,
          userText: text,
          villageMemory,
        });
        setCustomerHistory((prev) => [
          ...prev,
          {
            id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: 'npc',
            textEn: aiRes.reply_en,
            textZh: aiRes.reply_zh,
          },
        ]);
        setSpokenLogs((prev) => [
          ...prev.slice(-15),
          { npcName: customerEvent.customer.name, userText: text, npcReply: aiRes.reply_en },
        ]);
        pendingNpcReactionRef.current = {
          npc: 'customer',
          action: aiRes.npc_action,
          mood: aiRes.npc_mood,
        };
        if (aiRes.mood_delta !== 0) {
          setCustomerMoodBonus((p) => Math.max(-1, Math.min(3, p + aiRes.mood_delta)));
        }
        if (aiRes.accepted_substitute_drink_id) {
          const sub = aiRes.accepted_substitute_drink_id;
          setAgreedOrder((p) => ({ ...p, drinkId: sub }));
          setCraftDrinkId(sub);
          showToast(`✅ Switched order to ${DRINK_RECIPES[sub].nameEn}!`);
        }
        if (aiRes.order_confirmed) {
          setOrderConfirmed(true);
          playStepDing();
          if (tutorialStep === 0) setTutorialStep(1);
        }
        setLearning((prev) =>
          recordSkillAttempt(prev, {
            skillId: customerEvent.targetSkillId,
            usedHelp,
            succeeded: aiRes.skill_succeeded,
            tipEn: aiRes.gentle_tip_en,
            tipZh: aiRes.gentle_tip_zh,
          })
        );
        if (aiRes.gentle_tip_en) {
          setGentleTip({ en: aiRes.gentle_tip_en, zh: aiRes.gentle_tip_zh || '' });
          setDailyTracker((p) => ({
            ...p,
            upgradeTipEn: aiRes.gentle_tip_en!,
            upgradeTipZh: aiRes.gentle_tip_zh || null,
          }));
        }
        if (aiRes.skill_succeeded && !usedHelp && text.trim().split(/\s+/).length >= 3) {
          triggerEnglishCrit(text);
        }
      } else if (npc === 'rose') {
        const snapshot = roseHistRef.current;
        setRoseHistory((prev) => [...prev, userMsg]);
        const aiRes = await sendFarmChatTurn({
          config: apiConfig,
          business: businessRef.current,
          history: snapshot,
          userText: text,
        });
        setRoseHistory((prev) => [
          ...prev,
          {
            id: `rose-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: 'npc',
            textEn: aiRes.reply_en,
            textZh: aiRes.reply_zh,
          },
        ]);
        setSpokenLogs((prev) => [
          ...prev.slice(-15),
          { npcName: 'Rose', userText: text, npcReply: aiRes.reply_en },
        ]);
        pendingNpcReactionRef.current = {
          npc: 'rose',
          action: aiRes.npc_action,
          mood: aiRes.npc_mood,
        };
        if (aiRes.grant_perk && !rosePerkClaimed) {
          const perk = applyFarmChatPerk(businessRef.current);
          commitBusiness(perk.state);
          setRosePerkClaimed(true);
          playHarvestPop();
          showToast(
            bilingual
              ? `🌱 ${perk.data?.perkDescEn} (${perk.data?.perkDescZh})`
              : `🌱 ${perk.data?.perkDescEn}`
          );
        }
        // 同时给玩家发放跑腿任务 2 的「Rose 的草莓篮」去送给 Leo！
        if (
          questRef.current.statuses.q2_rose_basket !== 'completed' &&
          !questRef.current.bag.includes('berry_basket')
        ) {
          setQuestState((prev) =>
            setQuestStatus(addBagItems(prev, ['berry_basket']), 'q2_rose_basket', 'active')
          );
          showToast('🧺 Rose 托你把「新鲜浆果篮」送给中心广场的 Leo（可学隐藏蜂蜜特调配方）！');
        }
        setLearning((prev) =>
          recordSkillAttempt(prev, {
            skillId: 'farm_chat',
            usedHelp,
            succeeded: aiRes.skill_succeeded,
            tipEn: aiRes.gentle_tip_en,
            tipZh: aiRes.gentle_tip_zh,
          })
        );
        if (aiRes.gentle_tip_en) {
          setGentleTip({ en: aiRes.gentle_tip_en, zh: aiRes.gentle_tip_zh || '' });
          setDailyTracker((p) => ({
            ...p,
            upgradeTipEn: aiRes.gentle_tip_en!,
            upgradeTipZh: aiRes.gentle_tip_zh || null,
          }));
        }
        if (aiRes.skill_succeeded && !usedHelp && text.trim().split(/\s+/).length >= 3) {
          triggerEnglishCrit(text);
        }
      } else if (npc === 'leo') {
        const topic = SMALL_TALK_TOPICS[leoTopicIdx % SMALL_TALK_TOPICS.length];
        const snapshot = leoHistRef.current;
        setLeoHistory((prev) => [...prev, userMsg]);
        const aiRes = await sendSmallTalkTurn({
          config: apiConfig,
          topicPrompt: topic.topicPrompt,
          history: snapshot,
          userText: text,
        });
        setLeoHistory((prev) => [
          ...prev,
          {
            id: `leo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: 'npc',
            textEn: aiRes.reply_en,
            textZh: aiRes.reply_zh,
          },
        ]);
        setSpokenLogs((prev) => [
          ...prev.slice(-15),
          { npcName: 'Leo', userText: text, npcReply: aiRes.reply_en },
        ]);
        pendingNpcReactionRef.current = {
          npc: 'leo',
          action: aiRes.npc_action,
          mood: aiRes.npc_mood,
        };

        if (text.trim().split(/\s+/).length >= 3) {
          const updatedMem = appendVillageMemory(
            `Player told Leo (${topic.tagEn}): "${text.slice(0, 70)}"`
          );
          setVillageMemory(updatedMem);
        }

        if (aiRes.grant_perk && !leoPerkClaimed) {
          const perk = applySmallTalkPerk(businessRef.current);
          commitBusiness(perk.state);
          setLeoPerkClaimed(true);
          playCoinClink();
          triggerCoinPopup(`+$${perk.data?.coinsBonus.toFixed(1)} · +${perk.data?.repBonus} Rep`);
          showToast(
            bilingual
              ? '🌳 Leo will tell friends about your coffee shop! (+$3 & +4口碑)'
              : '🌳 Leo will bring friends to Sunny Brew! (+$3 & +4 Rep)'
          );
        }
        setLearning((prev) =>
          recordSkillAttempt(prev, {
            skillId: 'daily_small_talk',
            usedHelp,
            succeeded: aiRes.skill_succeeded,
            tipEn: aiRes.gentle_tip_en,
            tipZh: aiRes.gentle_tip_zh,
          })
        );
        if (aiRes.gentle_tip_en) {
          setGentleTip({ en: aiRes.gentle_tip_en, zh: aiRes.gentle_tip_zh || '' });
          setDailyTracker((p) => ({
            ...p,
            upgradeTipEn: aiRes.gentle_tip_en!,
            upgradeTipZh: aiRes.gentle_tip_zh || null,
          }));
        }
        if (aiRes.skill_succeeded && !usedHelp && text.trim().split(/\s+/).length >= 3) {
          triggerEnglishCrit(text);
        }
      } else if (npc === 'mia' || npc === 'emma' || npc === 'gus') {
        const snap =
          npc === 'mia'
            ? miaHistRef.current
            : npc === 'emma'
            ? emmaHistRef.current
            : gusHistRef.current;
        const setHist =
          npc === 'mia'
            ? setMiaHistory
            : npc === 'emma'
            ? setEmmaHistory
            : setGusHistory;
        const npcDisplayName =
          npc === 'mia' ? 'Mia' : npc === 'emma' ? 'Emma' : 'Captain Gus';

        setHist((prev) => [...prev, userMsg]);
        const aiRes = await sendSpecialNpcTurn({
          config: apiConfig,
          npcId: npc,
          history: snap,
          userText: text,
          hasCompass: questRef.current.bag.includes('compass_charm'),
        });
        setHist((prev) => [
          ...prev,
          {
            id: `${npc}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: 'npc',
            textEn: aiRes.reply_en,
            textZh: aiRes.reply_zh,
          },
        ]);
        setSpokenLogs((prev) => [
          ...prev.slice(-15),
          { npcName: npcDisplayName, userText: text, npcReply: aiRes.reply_en },
        ]);
        pendingNpcReactionRef.current = {
          npc,
          action: aiRes.npc_action,
          mood: aiRes.npc_mood,
        };

        // Deterministic quest completions for Mia / Emma / Captain Gus!
        if (aiRes.grant_perk) {
          if (npc === 'mia' && questRef.current.statuses.q4_mia_bakery !== 'completed') {
            commitBusiness(
              grantQuestReward(businessRef.current, {
                coins: 15,
                reputation: 8,
                unlockCroissantPartner: true,
              })
            );
            setQuestState((prev) =>
              setQuestStatus(
                addBagItems(prev, ['croissant_box', 'pier_key']),
                'q4_mia_bakery',
                'completed'
              )
            );
            playLevelUp();
            triggerCoinPopup('+$15 · +$3.5/cup · 🔑 Pier Key!');
            showToast('🥐 达成烘焙坊联名！每杯永久 +$3.5，并获赠 🔑 湖畔栈桥钥匙！');
          } else if (
            npc === 'emma' &&
            questRef.current.statuses.q5_emma_grant !== 'completed'
          ) {
            commitBusiness(
              grantQuestReward(businessRef.current, { coins: 20, reputation: 8 })
            );
            setQuestState((prev) => setQuestStatus(prev, 'q5_emma_grant', 'completed'));
            playLevelUp();
            triggerCoinPopup('💰 +$20 Startup Grant!');
            showToast('📸 Emma 赞助了你 $20 创业基金并帮你全网宣传（口碑 +8）！');
          } else if (
            npc === 'gus' &&
            questRef.current.statuses.q6_gus_pier !== 'completed'
          ) {
            const hasCompass = questRef.current.bag.includes('compass_charm');
            if (hasCompass) {
              commitBusiness(
                grantQuestReward(businessRef.current, {
                  coins: 25,
                  reputation: 12,
                  beansBonus: 3,
                  unlockVillageLegend: true,
                })
              );
              setQuestState((prev) =>
                setQuestStatus(
                  addBagItems(removeBagItems(prev, ['compass_charm']), ['golden_beans']),
                  'q6_gus_pier',
                  'completed'
                )
              );
              playLevelUp();
              triggerCoinPopup('🏆 +$25 · Village Legend!');
              showToast('🌊 老船长送你蓝山黄金豆 +$25，恭喜达成「Sunny Village 传奇创始人」！');
            } else {
              showToast('🧭 提示：湖边芦苇旁有发光的黄铜罗盘，捡回来交给老船长领 $25 终极大奖！');
            }
          }
        }

        if (aiRes.gentle_tip_en) {
          setGentleTip({ en: aiRes.gentle_tip_en, zh: aiRes.gentle_tip_zh || '' });
        }
        if (aiRes.skill_succeeded && !usedHelp && text.trim().split(/\s+/).length >= 3) {
          triggerEnglishCrit(text);
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Request failed — please retry');
    } finally {
      setIsSending(false);
    }
  };

  // Switch Leo to a fresh small-talk topic
  const handleNextSmallTalkTopic = () => {
    const nextIdx = (leoTopicIdx + 1) % SMALL_TALK_TOPICS.length;
    setLeoTopicIdx(nextIdx);
    setLeoPerkClaimed(false);
    const t = SMALL_TALK_TOPICS[nextIdx];
    setLeoHistory([
      {
        id: `leo-open-${nextIdx}-${Date.now()}`,
        sender: 'npc',
        textEn: t.openingEn,
        textZh: t.openingZh,
      },
    ]);
  };

  const handleBuyUpgrade = (upgradeId: string) => {
    const res = buyShopUpgrade(business, upgradeId);
    if (!res.ok || !res.data) {
      showToast(res.errorZh || 'Not enough coins');
      return;
    }
    commitBusiness(res.state);
    playLevelUp();
    showToast(`✨ Unlocked ${res.data.upgrade.nameEn}! (+$${res.data.upgrade.priceBonus}/cup)`);
  };

  const handleToggleShowcaseMode = () => {
    if (!showcaseMode) {
      preShowcaseBackupRef.current = businessRef.current;
      const showcase = createShowcaseBusinessState();
      setBusiness(showcase);
      sceneRef.current?.syncBusinessState(showcase);
      setShowcaseMode(true);
      setCleanRecordMode(true);
      setShowGameMenu(false);
      playLevelUp();
      showToast('🎬 展厅全开模式已开启：全镇 6 区 + 满级装饰 + 黄金作物，可直接录屏！');
    } else {
      const prev = preShowcaseBackupRef.current ?? loadBusinessState();
      setBusiness(prev);
      sceneRef.current?.syncBusinessState(prev);
      setShowcaseMode(false);
      setCleanRecordMode(false);
      setShowGameMenu(false);
      showToast('↩️ 已恢复你的正常创业进度');
    }
  };

  const handleResetAll = () => {
    const freshB = resetBusinessState();
    const freshL = resetLearningState();
    const freshQ = resetQuestState();
    setBusiness(freshB);
    setLearning(freshL);
    setQuestState(freshQ);
    setTutorialStep(0);
    setMarketCart([]);
    setSpokenLogs([]);
    setRosePerkClaimed(false);
    setLeoPerkClaimed(false);
    closeNpcTalk();
    sceneRef.current?.syncBusinessState(freshB);
    sceneRef.current?.syncQuestTreasures([]);
    sceneRef.current?.walkToZone('shop');
    showToast('Reset save — Day 1 ready!');
  };

  // Computed badges & active dialogue config
  const ripePlotCount = useMemo(
    () => business.plots.filter((p) => p.stage === 'ready').length,
    [business.plots]
  );
  const lowStockCount = useMemo(
    () =>
      (Object.keys(INGREDIENTS) as IngredientId[]).filter(
        (id) => (business.inventory[id] ?? 0) <= 1
      ).length,
    [business.inventory]
  );
  const independentSkillCount = (
    Object.keys(LANGUAGE_SKILLS) as LanguageSkillId[]
  ).filter((id) => learning.skills[id].status === 'independent').length;

  const agreedRecipe = DRINK_RECIPES[agreedOrder.drinkId];
  const agreedStockCheck = checkRecipeStock(business, agreedOrder.drinkId);
  const craftStockCheck = checkRecipeStock(business, craftDrinkId);
  const currentCraftAction =
    craftProgress < 3
      ? CRAFT_STEPS[craftProgress]
      : { verbEn: 'Serve', verbZh: '出杯收款' };

  const currentLeoTopic = SMALL_TALK_TOPICS[leoTopicIdx % SMALL_TALK_TOPICS.length];

  // Build active NPC dialogue metadata
  const activeDialogueConfig = useMemo((): {
    name: string;
    badgeEn: string;
    badgeZh: string;
    accent: string;
    messages: EntrepreneurChatMsg[];
    hint: DialogueHintData;
    actionBanner?: React.ReactNode;
  } | null => {
    if (!activeNpc) return null;

    if (activeNpc === 'ben') {
      const targetIng = inspectedCrate ?? 'oat_milk';
      const targetSpec = INGREDIENTS[targetIng];
      let quoteBanner: React.ReactNode = (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[11px]">
          <span className="text-amber-200">
            🗣️ Tell Ben what to buy (e.g. <b>"Two {targetSpec.nameEn.toLowerCase()}, please"</b>)
            {bilingual ? ' · 开口告诉 Ben 要买什么后解锁付款' : ''}
          </span>
          {business.activeMarketDiscount > 0 && (
            <span className="rounded-md bg-emerald-500 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
              -{Math.round(business.activeMarketDiscount * 100)}% OFF
            </span>
          )}
        </div>
      );

      if (marketCart.length > 0) {
        let total = 0;
        let listTotal = 0;
        for (const it of marketCart) {
          const { listPrice, finalPrice } = getMarketUnitPrice(business, it.ingredientId);
          total += finalPrice * it.quantity;
          listTotal += listPrice * it.quantity;
        }
        total = roundMoney(total);
        listTotal = roundMoney(listTotal);
        const canAfford = business.coins >= total;
        const pct = Math.round(business.activeMarketDiscount * 100);
        quoteBanner = (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {marketCart.map((it) => {
                const sp = INGREDIENTS[it.ingredientId];
                return (
                  <span
                    key={it.ingredientId}
                    className="rounded-lg bg-black/25 px-1.5 py-0.5 font-bold text-white"
                  >
                    {sp.emoji} {it.quantity}× {sp.nameEn.split(' ')[0]}
                  </span>
                );
              })}
              <span className="ml-1 font-black text-emerald-300">${total.toFixed(1)}</span>
              {total < listTotal && (
                <>
                  <span className="text-[11px] text-slate-400 line-through">
                    ${listTotal.toFixed(1)}
                  </span>
                  <span className="rounded bg-emerald-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                    -{pct}%
                  </span>
                </>
              )}
            </div>
            <button
              onClick={handleConfirmMarketCart}
              disabled={!canAfford}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-black transition ${
                canAfford
                  ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300 shadow-lg'
                  : 'bg-slate-700 text-slate-400 cursor-not-allowed'
              }`}
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              {canAfford ? `Pay $${total.toFixed(1)}` : 'Not Enough Coins'}
            </button>
          </div>
        );
      }

      const hasBenLatte = questState.bag.includes('hot_latte_parcel');
      return {
        name: 'Uncle Ben',
        badgeEn: "Ben's Market",
        badgeZh: '原料进货',
        accent: 'text-rose-300',
        messages: benHistory,
        hint: {
          keywords: ['oat milk', 'beans', 'two packs', 'small discount'],
          clozeEn: 'Hi Ben! Two packs of [oat milk], please. Any [discount]?',
          fullEn: `Hi Ben! Can I buy two packs of ${targetSpec.nameEn.toLowerCase()}? Any small discount?`,
          fullZh: `嗨 Ben！我能买两份${targetSpec.nameZh}吗？能给点小折扣吗？`,
        },
        actionBanner: (
          <div className="space-y-1.5">
            {hasBenLatte && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/60 bg-amber-400/20 px-3 py-2 text-xs">
                <span className="font-bold text-amber-200">
                  ☕ You brought Ben&apos;s Hot Latte!
                </span>
                <button
                  onClick={handleDeliverLatteToBen}
                  className="rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-300 shadow"
                >
                  Deliver (+$12 &amp; 🔑 Farm Key)
                </button>
              </div>
            )}
            {quoteBanner}
          </div>
        ),
      };
    }

    if (activeNpc === 'mia') {
      return {
        name: 'Mia',
        badgeEn: "Mia's Bakery",
        badgeZh: '烘焙坊联名',
        accent: 'text-pink-300',
        messages: miaHistory,
        hint: {
          keywords: ['partner', 'croissants', 'coffee combo', 'great idea'],
          clozeEn: 'Yes! Let us [partner] up and sell [croissants] with coffee!',
          fullEn: 'Yes! Let us partner up and sell your warm croissants with my coffee!',
          fullZh: '太好了！我们联名把你的热可颂和我的咖啡配成套餐卖吧！',
        },
      };
    }

    if (activeNpc === 'emma') {
      return {
        name: 'Emma',
        badgeEn: 'Food Blogger',
        badgeZh: '美食探店赞助',
        accent: 'text-amber-300',
        messages: emmaHistory,
        hint: {
          keywords: ['Sunny Brew', 'fresh beans', 'cozy', 'Mochi'],
          clozeEn: 'I run [Sunny Brew]! We grow [fresh beans] right on our farm!',
          fullEn: 'I run Sunny Brew! We grow fresh beans on our farm and serve cozy lattes!',
          fullZh: '我开了 Sunny Brew！我们在自家农场种新鲜咖啡豆，做暖心拿铁！',
        },
      };
    }

    if (activeNpc === 'gus') {
      return {
        name: 'Captain Gus',
        badgeEn: 'Lakeside Pier',
        badgeZh: '环球旅行故事',
        accent: 'text-sky-300',
        messages: gusHistory,
        hint: {
          keywords: ['travel', 'beach', 'sea', 'dream trip'],
          clozeEn: 'I love to [travel]! My dream trip is visiting a sunny [beach].',
          fullEn: 'I would love to travel by the sea and try local coffee everywhere!',
          fullZh: '我超想去海边旅行，品尝世界各地的本地咖啡！',
        },
      };
    }

    if (activeNpc === 'rose') {
      return {
        name: 'Rose',
        badgeEn: 'Farm Neighbor',
        badgeZh: '农场邻居',
        accent: 'text-emerald-300',
        messages: roseHistory,
        hint: FARM_CHAT_INTRO.hint,
        actionBanner: rosePerkClaimed ? (
          <div className="rounded-xl bg-emerald-500/15 px-3 py-1.5 text-[11px] text-emerald-200">
            ✨ Rose boosted your farm today! {bilingual ? '（已获得今日农场加速/赠礼）' : ''}
          </div>
        ) : undefined,
      };
    }

    if (activeNpc === 'leo') {
      const hasBasket = questState.bag.includes('berry_basket');
      const hasGlasses = questState.bag.includes('lost_glasses');
      return {
        name: 'Leo',
        badgeEn: currentLeoTopic.tagEn,
        badgeZh: currentLeoTopic.tagZh,
        accent: 'text-sky-300',
        messages: leoHistory,
        hint: currentLeoTopic.hint,
        actionBanner: (
          <div className="space-y-1.5">
            {hasBasket && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/60 bg-amber-400/20 px-3 py-2 text-xs">
                <span className="font-bold text-amber-200">
                  🧺 Deliver Rose&apos;s Berry Basket!
                </span>
                <button
                  onClick={handleDeliverBasketToLeo}
                  className="rounded-xl bg-amber-400 px-3 py-1 text-xs font-black text-slate-950"
                >
                  Give Basket (+$10 &amp; 📜 Recipe)
                </button>
              </div>
            )}
            {hasGlasses && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-300/60 bg-emerald-400/20 px-3 py-2 text-xs">
                <span className="font-bold text-emerald-200">
                  👓 Return Leo&apos;s Lost Glasses!
                </span>
                <button
                  onClick={handleReturnGlassesToLeo}
                  className="rounded-xl bg-emerald-400 px-3 py-1 text-xs font-black text-slate-950"
                >
                  Return (+$12 &amp; 🔑 Bakery Key)
                </button>
              </div>
            )}
            {leoPerkClaimed && (
              <div className="flex items-center justify-between rounded-xl bg-sky-500/15 px-3 py-1.5 text-[11px] text-sky-200">
                <span>💬 Great chat! +$3 &amp; +4 Rep earned.</span>
                <button
                  onClick={handleNextSmallTalkTopic}
                  className="rounded-lg bg-sky-400 px-2 py-0.5 text-[10px] font-black text-slate-950"
                >
                  Next Topic →
                </button>
              </div>
            )}
          </div>
        ),
      };
    }

    return {
      name: customerEvent.customer.name,
      badgeEn: orderConfirmed ? 'Ready for Drink' : 'Order Chat',
      badgeZh: orderConfirmed ? '已确认·去吧台做杯' : customerEvent.eventTagZh,
      accent: 'text-amber-300',
      messages: customerHistory,
      hint: customerEvent.onDemandHint,
      actionBanner: orderConfirmed ? (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs">
          <span className="font-bold text-emerald-200">
            ✅ Order confirmed! Ready to make {agreedRecipe.emoji} {agreedRecipe.nameEn}
          </span>
          <button
            onClick={closeNpcTalk}
            className="shrink-0 rounded-xl bg-emerald-400 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-emerald-300"
          >
            Go Craft →
          </button>
        </div>
      ) : undefined,
    };
  }, [
    activeNpc,
    benHistory,
    bilingual,
    business,
    currentLeoTopic,
    customerEvent,
    customerHistory,
    inspectedCrate,
    leoHistory,
    leoPerkClaimed,
    marketCart,
    miaHistory,
    emmaHistory,
    gusHistory,
    orderConfirmed,
    questState,
    roseHistory,
    rosePerkClaimed,
  ]);

  const tutorialCopy = [
    {
      en: '🐱 Mochi: Click Customer (or E)! Stuck? Tap "🐱 问Mochi" & ask me in Chinese!',
      zh: '点顾客开聊！不知道怎么回英文？点「🐱 问Mochi」直接说中文问店猫！',
    },
    {
      en: '🐱 Mochi: Great! Now tap Grind → Pour → Steam → Serve on the right bar!',
      zh: '太棒了！现在在右侧吧台做出第一杯咖啡赚金币吧',
    },
    {
      en: '🐱 Mochi: Walk north to Market & tell Ben what to buy (e.g. "Two oat milk")!',
      zh: '去北边原料市场开口告诉 Ben 想买什么（顺便问问折扣）',
    },
    {
      en: '🐱 Mochi: Walk west to Sunny Farm to harvest beans, or stroll Fountain Square to meet Leo & Emma!',
      zh: '去西边阳光农场收咖啡果，或去中心喷泉广场找 Leo 和探店博主 Emma 聊天赢赞助！',
    },
  ][tutorialStep];

  const primaryQuest = useMemo(
    () => getPrimaryActiveQuest(questState, business.unlockedAreas),
    [questState, business.unlockedAreas]
  );

  const completedQuestsCount = useMemo(
    () =>
      Object.values(questState.statuses).filter((s) => s === 'completed').length,
    [questState.statuses]
  );

  const nearbyLabel =
    nearby?.kind === 'npc'
      ? nearby.npcId === 'customer'
        ? { name: customerEvent.customer.name, verb: 'Take Order', zh: '接待顾客' }
        : nearby.npcId === 'ben'
        ? { name: 'Uncle Ben', verb: 'Buy & Bargain', zh: '开口进货/送拿铁' }
        : nearby.npcId === 'rose'
        ? { name: 'Rose', verb: 'Farm Chat', zh: '聊种植领篮子' }
        : nearby.npcId === 'mia'
        ? { name: 'Mia', verb: 'Bakery Partner', zh: '谈可颂甜点联名' }
        : nearby.npcId === 'emma'
        ? { name: 'Emma', verb: 'Blogger Grant', zh: '聊故事赢$20赞助' }
        : nearby.npcId === 'gus'
        ? { name: 'Captain Gus', verb: 'Travel Tales', zh: '聊环球旅行/还罗盘' }
        : { name: 'Leo', verb: 'Small Talk', zh: '日常寒暄/交任务' }
      : null;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-sky-200 select-none text-white">
      {/* First-Person Walkable 3D Village Canvas */}
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* ==================== TOP WARM ANIMAL-CROSSING HUD ==================== */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 p-3">
        {/* Left: Cozy Cream-Wood Status Pill + Compact Stock Strip */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2 rounded-full border-2 border-amber-300/90 bg-amber-50/94 px-3.5 py-1.5 text-amber-950 backdrop-blur-md shadow-lg">
            <span className="flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-black text-white shadow-sm">
              ☀️ Day {business.day}
            </span>
            <span className="flex items-center gap-1 text-sm font-black text-amber-700">
              <Coins className="h-4 w-4 text-amber-500" />${business.coins.toFixed(1)}
            </span>
            <div className="h-3.5 w-px bg-amber-300/80" />
            <span className="flex items-center gap-1 text-xs font-black text-emerald-700">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
              {business.reputation}
            </span>
            {cleanRecordMode && (
              <button
                onClick={() => setCleanRecordMode(false)}
                title="退出录屏纯净模式"
                className="ml-0.5 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-black text-white hover:bg-rose-600"
              >
                ● REC
              </button>
            )}
          </div>

          {/* Warm Compact Stock Pills */}
          <div className="flex flex-wrap items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50/88 px-2.5 py-1 text-amber-950 backdrop-blur-md shadow-md w-fit">
            {(Object.keys(INGREDIENTS) as IngredientId[]).map((id) => {
              const spec = INGREDIENTS[id];
              const count = business.inventory[id] ?? 0;
              const isEmpty = count === 0;
              const shortEn =
                id === 'beans'
                  ? 'Beans'
                  : id === 'milk'
                  ? 'Milk'
                  : id === 'oat_milk'
                  ? 'Oat'
                  : id === 'syrup'
                  ? 'Mint'
                  : 'Cups';
              return (
                <div
                  key={id}
                  title={`${spec.nameEn} (${spec.nameZh})`}
                  className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    isEmpty
                      ? 'bg-rose-500 text-white shadow-sm'
                      : count === 1
                      ? 'bg-amber-200 text-amber-950'
                      : 'bg-amber-100/80 text-amber-900'
                  }`}
                >
                  <span>{spec.emoji}</span>
                  <span className="hidden md:inline opacity-80">{shortEn}</span>
                  <span>{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: ONLY 3 Clean Cozy Game Buttons (Quests / Mochi / Menu Drawer) */}
        <div className="pointer-events-auto relative flex items-center gap-1.5">
          <button
            onClick={() => {
              setShowGameMenu(false);
              setShowQuestBag(true);
            }}
            className="flex items-center gap-1.5 rounded-full border-2 border-amber-300/90 bg-amber-50/94 px-3 py-1.5 text-xs font-black text-amber-950 hover:bg-amber-100 backdrop-blur-md shadow-lg transition"
          >
            <ScrollText className="h-3.5 w-3.5 text-amber-700" />
            <span>
              Quests {completedQuestsCount}/{VILLAGE_QUESTS.length}
            </span>
            {questState.bag.length > 0 && (
              <span className="rounded-full bg-emerald-600 px-1.5 py-0.2 text-[10px] font-black text-white">
                🎒{questState.bag.length}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setShowGameMenu(false);
              setShowMochiDebrief(true);
            }}
            className="flex items-center gap-1 rounded-full border-2 border-orange-300 bg-orange-100/95 px-3 py-1.5 text-xs font-black text-orange-950 hover:bg-orange-200 backdrop-blur-md shadow-lg transition"
          >
            <span>🐱 Mochi</span>
            {spokenLogs.length > 0 && (
              <span className="rounded-full bg-orange-500 px-1.5 text-[10px] font-black text-white">
                {spokenLogs.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setShowGameMenu((m) => !m)}
            aria-label="Game Menu"
            className={`flex items-center gap-1 rounded-full border-2 px-3 py-1.5 text-xs font-black backdrop-blur-md shadow-lg transition ${
              showGameMenu
                ? 'border-emerald-500 bg-emerald-600 text-white'
                : 'border-amber-300/90 bg-amber-50/94 text-amber-950 hover:bg-amber-100'
            }`}
          >
            {showGameMenu ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            <span className="hidden sm:inline">Menu</span>
          </button>

          {/* Cozy Cream Game Menu Drawer */}
          {showGameMenu && (
            <div className="absolute right-0 top-11 z-40 w-64 rounded-3xl border-2 border-amber-300 bg-amber-50/98 p-2.5 text-amber-950 shadow-2xl backdrop-blur-md">
              <div className="px-2.5 pb-1.5 text-[10px] font-black uppercase tracking-wider text-amber-700/80">
                Sunny Village · 菜单
              </div>
              <div className="space-y-1">
                <button
                  onClick={() => {
                    setShowGameMenu(false);
                    setShowVoiceSettings(true);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-xs font-bold hover:bg-amber-200/70 transition"
                >
                  <span className="flex items-center gap-2">
                    <Mic className="h-3.5 w-3.5 text-pink-600" /> Character Voices · 角色配音
                  </span>
                </button>

                <button
                  onClick={() => {
                    setShowGameMenu(false);
                    setShowUpgradesModal(true);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-xs font-bold hover:bg-amber-200/70 transition"
                >
                  <span className="flex items-center gap-2">
                    <TrendingUp className="h-3.5 w-3.5 text-amber-600" /> Upgrades &amp; Expand
                  </span>
                  <span className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[10px] font-black">
                    {business.unlockedUpgrades.length}/{SHOP_UPGRADES.length}
                  </span>
                </button>

                <button
                  onClick={() => {
                    setShowGameMenu(false);
                    setShowLearningModal(true);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-xs font-bold hover:bg-amber-200/70 transition"
                >
                  <span className="flex items-center gap-2">
                    <BookOpen className="h-3.5 w-3.5 text-sky-600" /> Speaking Skills
                  </span>
                  <span className="rounded-full bg-sky-200 px-1.5 py-0.5 text-[10px] font-black text-sky-900">
                    {independentSkillCount}/8
                  </span>
                </button>

                <div className="my-1.5 h-px bg-amber-200" />

                <button
                  onClick={() => setBilingual((b) => !b)}
                  className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-xs font-bold hover:bg-amber-200/70 transition"
                >
                  <span className="flex items-center gap-2">
                    <Languages className="h-3.5 w-3.5 text-emerald-600" /> Subtitles
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                    {bilingual ? 'EN · 中' : 'EN Only'}
                  </span>
                </button>

                <button
                  onClick={onToggleSfx}
                  className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-xs font-bold hover:bg-amber-200/70 transition"
                >
                  <span className="flex items-center gap-2">
                    {sfxOff ? (
                      <VolumeX className="h-3.5 w-3.5 text-slate-500" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                    Sound FX
                  </span>
                  <span className="text-[10px] font-black text-amber-700">
                    {sfxOff ? 'OFF' : 'ON'}
                  </span>
                </button>

                <button
                  onClick={handleToggleShowcaseMode}
                  className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-xs font-bold hover:bg-amber-200/70 transition"
                >
                  <span className="flex items-center gap-2">
                    <Film className="h-3.5 w-3.5 text-purple-600" /> Showcase Mode · 展厅全开
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                      showcaseMode
                        ? 'bg-purple-600 text-white'
                        : 'bg-amber-200/80 text-amber-900'
                    }`}
                  >
                    {showcaseMode ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    setCleanRecordMode((c) => !c);
                    setShowGameMenu(false);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-xs font-bold hover:bg-amber-200/70 transition"
                >
                  <span className="flex items-center gap-2">
                    <Video className="h-3.5 w-3.5 text-rose-500" /> Clean Record Mode
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                      cleanRecordMode
                        ? 'bg-rose-500 text-white'
                        : 'bg-amber-200/80 text-amber-900'
                    }`}
                  >
                    {cleanRecordMode ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    setShowGameMenu(false);
                    onOpenSettings();
                  }}
                  className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-xs font-bold hover:bg-amber-200/70 transition"
                >
                  <span className="flex items-center gap-2">
                    <Settings className="h-3.5 w-3.5 text-slate-600" /> DeepSeek API
                  </span>
                  <span className="text-[10px] font-bold text-amber-700 truncate max-w-[92px]">
                    {apiConfig.apiKey ? apiConfig.model : 'Demo'}
                  </span>
                </button>

                <div className="my-1.5 h-px bg-amber-200" />

                <div className="flex items-center justify-between gap-1.5 px-1 pt-0.5">
                  <span className="text-[10px] font-bold text-amber-700/80">Legacy:</span>
                  <div className="flex gap-1">
                    <button
                      onClick={() => {
                        setShowGameMenu(false);
                        onSwitchToLegacyCampaign('town');
                      }}
                      className="rounded-xl bg-amber-200/80 px-2.5 py-1 text-[10px] font-black text-amber-950 hover:bg-amber-300"
                    >
                      Town
                    </button>
                    <button
                      onClick={() => {
                        setShowGameMenu(false);
                        onSwitchToLegacyCampaign('pm_office');
                      }}
                      className="rounded-xl bg-amber-200/80 px-2.5 py-1 text-[10px] font-black text-amber-950 hover:bg-amber-300"
                    >
                      PM Office
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ==================== TOP-CENTER 6-ZONE QUICK-WALK NAVIGATION ==================== */}
      {!activeNpc && (
        <div className="pointer-events-auto fixed left-1/2 top-[92px] sm:top-3 z-20 -translate-x-1/2 flex flex-wrap justify-center items-center gap-1 rounded-full border-2 border-amber-300/90 bg-amber-50/92 p-1 text-amber-950 backdrop-blur-md shadow-lg max-w-[96vw]">
          {(
            [
              { id: 'shop', label: 'Shop', icon: Store, locked: false, hasKey: false, cost: 0, badge: !orderConfirmed ? '•' : null },
              { id: 'market', label: 'Market', icon: ShoppingBag, locked: false, hasKey: false, cost: 0, badge: questState.bag.includes('hot_latte_parcel') ? '☕' : lowStockCount > 0 ? '!' : null },
              {
                id: 'farm',
                label: 'Farm',
                icon: Sprout,
                locked: !business.unlockedAreas.includes('farm'),
                hasKey: questState.bag.includes('farm_key'),
                cost: 18,
                badge: business.unlockedAreas.includes('farm') && ripePlotCount > 0 ? `${ripePlotCount}` : null,
              },
              {
                id: 'square',
                label: 'Square',
                icon: Trees,
                locked: !business.unlockedAreas.includes('square'),
                hasKey: false,
                cost: 24,
                badge: business.unlockedAreas.includes('square') && (questState.bag.includes('berry_basket') || questState.bag.includes('lost_glasses')) ? '!' : null,
              },
              {
                id: 'bakery',
                label: 'Bakery',
                icon: Croissant,
                locked: !business.unlockedAreas.includes('bakery'),
                hasKey: questState.bag.includes('bakery_key'),
                cost: 32,
                badge: business.unlockedAreas.includes('bakery') && questState.statuses.q4_mia_bakery !== 'completed' ? '🥐' : null,
              },
              {
                id: 'pier',
                label: 'Pier',
                icon: Anchor,
                locked: !business.unlockedAreas.includes('pier'),
                hasKey: questState.bag.includes('pier_key'),
                cost: 36,
                badge: business.unlockedAreas.includes('pier') && questState.statuses.q6_gus_pier !== 'completed' ? '🌊' : null,
              },
            ] as const
          ).map((z) => {
            const Icon = z.icon;
            const active = currentZone === z.id;
            return (
              <button
                key={z.id}
                onClick={() => {
                  setShowGameMenu(false);
                  if (z.locked) {
                    sceneRef.current?.walkToZone(z.id);
                    setPendingExpansion(z.id as 'farm' | 'square' | 'bakery' | 'pier');
                  } else {
                    sceneRef.current?.walkToZone(z.id);
                  }
                }}
                className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black transition ${
                  z.locked && z.hasKey
                    ? 'bg-emerald-500 text-white animate-pulse shadow'
                    : z.locked
                    ? 'bg-amber-100/90 text-amber-800 border border-amber-300/80 hover:bg-amber-200/80'
                    : active
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-amber-950 hover:bg-amber-200/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {z.locked ? (z.hasKey ? `🔑 ${z.label}` : `🔒 ${z.label} $${z.cost}`) : z.label}
                {z.badge && (
                  <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-black text-amber-950">
                    {z.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* ==================== ONBOARDING OR ACTIVE QUEST RIBBON ==================== */}
      {!cleanRecordMode && tutorialStep < 4 && tutorialCopy ? (
        <div className="pointer-events-auto fixed left-1/2 top-[146px] sm:top-[58px] z-20 -translate-x-1/2 flex items-center gap-2.5 rounded-full border-2 border-amber-300/90 bg-amber-50/95 px-4 py-1.5 text-amber-950 backdrop-blur-md shadow-lg max-w-[92vw]">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-500 animate-pulse" />
          <div className="text-xs">
            <div className="font-black text-amber-950">{tutorialCopy.en}</div>
            {bilingual && (
              <div className="text-[11px] text-amber-800/85">{tutorialCopy.zh}</div>
            )}
          </div>
          <button
            onClick={() => {
              setTutorialStep(4);
              commitBusiness({ ...business, tutorialDone: true });
            }}
            className="ml-1 shrink-0 rounded-full bg-amber-200/90 px-2.5 py-0.5 text-[10px] font-black text-amber-900 hover:bg-amber-300"
          >
            Skip
          </button>
        </div>
      ) : !cleanRecordMode && primaryQuest && !activeNpc ? (
        <button
          onClick={() => setShowQuestBag(true)}
          className="pointer-events-auto fixed left-1/2 top-[146px] sm:top-[58px] z-20 -translate-x-1/2 flex items-center gap-2 rounded-full border-2 border-emerald-400/70 bg-amber-50/94 px-3.5 py-1.5 text-xs text-amber-950 backdrop-blur-md shadow-lg hover:bg-amber-100 max-w-[92vw]"
        >
          <span>{primaryQuest.emoji}</span>
          <span className="font-black text-emerald-800 truncate">
            {bilingual ? primaryQuest.titleZh : primaryQuest.titleEn}
          </span>
          <span className="hidden md:inline text-[11px] text-amber-800/85 truncate">
            · {bilingual ? primaryQuest.stepHintZh : primaryQuest.stepHintEn}
          </span>
        </button>
      ) : null}

      {/* Floating Coin Reward, Natural English Crit & Toast */}
      {critBanner && (
        <div className="pointer-events-none fixed left-1/2 top-[24%] z-40 -translate-x-1/2 animate-bounce rounded-2xl border border-amber-200/70 bg-gradient-to-r from-amber-400 to-emerald-400 px-5 py-2 text-sm font-black text-slate-950 shadow-2xl">
          {critBanner}
        </div>
      )}
      {coinPopup && (
        <div className="pointer-events-none fixed left-1/2 top-1/3 z-40 -translate-x-1/2 animate-bounce rounded-2xl bg-amber-400 px-5 py-2 text-xl font-black text-slate-950 shadow-2xl">
          💰 {coinPopup}
        </div>
      )}
      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-[196px] sm:top-[112px] z-30 -translate-x-1/2 rounded-xl border border-white/15 bg-slate-900/92 px-4 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md">
          {toast}
        </div>
      )}

      {/* ==================== MARKET CRATE INSPECT POPUP (Click 3D Crate) ==================== */}
      {inspectedCrate && !activeNpc && (
        <div className="pointer-events-auto fixed left-1/2 bottom-24 z-20 -translate-x-1/2 flex items-center gap-3 rounded-2xl border border-rose-400/40 bg-slate-900/92 px-4 py-2.5 backdrop-blur-md shadow-2xl">
          <div className="text-xs">
            <div className="font-black text-white">
              {INGREDIENTS[inspectedCrate].emoji} {INGREDIENTS[inspectedCrate].nameEn} · $
              {getMarketUnitPrice(business, inspectedCrate).finalPrice.toFixed(1)}
            </div>
            <div className="text-[11px] text-slate-300">
              {bilingual
                ? `库存 ${business.inventory[inspectedCrate]} · 请向 Ben 开口说要买几份`
                : `Stock: ${business.inventory[inspectedCrate]} · Ask Ben to buy!`}
            </div>
          </div>
          <button
            onClick={() => openNpcTalk('ben')}
            className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-emerald-400"
          >
            Ask Ben →
          </button>
          <button
            onClick={() => setInspectedCrate(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ==================== SHOP CONTEXT PANELS (ONLY when in Shop!) ==================== */}
      {currentZone === 'shop' && (
        <>
          {/* Cozy Café Paper Receipt Order Ticket (Left) */}
          <div className="pointer-events-auto fixed left-3 top-[194px] sm:top-[106px] z-20 w-[min(45vw,238px)] rounded-2xl border-2 border-amber-300/90 bg-amber-50/94 p-2.5 text-amber-950 backdrop-blur-md shadow-xl">
            <div className="flex items-center justify-between border-b border-dashed border-amber-300 pb-1 text-[10px] font-black">
              <span className="tracking-wide text-amber-800">🧾 ORDER TICKET</span>
              <span
                className={`rounded-full px-1.5 py-0.5 ${
                  orderConfirmed
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-sky-100 text-sky-800'
                }`}
              >
                {orderConfirmed ? '✓ Confirmed' : '💬 Ask First'}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs font-black text-amber-950">
              <span>
                {agreedRecipe.emoji} {agreedRecipe.nameEn}
              </span>
              <span className="text-emerald-700">
                ${getDrinkSellingPrice(business, agreedOrder.drinkId).toFixed(1)}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-amber-800/90">
              {agreedOrder.temp === 'iced' ? '🧊 Iced' : '🔥 Hot'} ·{' '}
              {agreedOrder.sugar === 'less_sugar' ? 'Less Sugar' : 'Regular'}
            </div>
            {bilingual && (
              <p className="mt-1 text-[10px] leading-snug text-amber-900/75">
                {customerEvent.situationZh}
              </p>
            )}
            {!agreedStockCheck.canCraft && (
              <div className="mt-1.5 rounded-xl bg-rose-100 border border-rose-300 px-2 py-1 text-[10px] font-bold text-rose-700">
                ⚠️ Missing:{' '}
                {agreedStockCheck.missing.map((m) => INGREDIENTS[m].nameEn).join(', ')}
              </div>
            )}
          </div>

          {/* Warm Espresso Bar Crafter (Right — Single-Focus: folds neatly into pill while chatting!) */}
          {activeNpc === 'customer' ? (
            <button
              onClick={closeNpcTalk}
              className="pointer-events-auto fixed right-3 top-[194px] sm:top-[106px] z-20 flex items-center gap-1.5 rounded-full border-2 border-amber-300 bg-[#3a2216]/94 px-3.5 py-2 text-xs font-black text-amber-100 backdrop-blur-md shadow-xl hover:bg-[#4d2d1d]"
            >
              <Coffee className="h-4 w-4 text-amber-300" />
              {orderConfirmed ? 'Craft Now →' : 'Espresso Bar'}
            </button>
          ) : (
            <div className="pointer-events-auto fixed right-3 top-[194px] sm:top-[106px] z-20 w-[min(45vw,238px)] rounded-2xl border-2 border-amber-400/70 bg-[#2d1a11]/92 p-2.5 text-amber-50 backdrop-blur-md shadow-xl">
              <div className="mb-1.5 flex items-center justify-between border-b border-amber-200/15 pb-1">
                <span className="flex items-center gap-1 text-[11px] font-black text-amber-200">
                  <Coffee className="h-3.5 w-3.5 text-amber-400" /> ESPRESSO BAR
                </span>
                <span className="rounded-full bg-amber-400/20 px-1.5 text-[10px] font-bold text-amber-200">
                  {craftProgress}/3
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1">
                {(Object.keys(DRINK_RECIPES) as DrinkId[])
                  .filter((did) => did !== 'honey_latte' || business.honeyRecipeUnlocked)
                  .map((did) => {
                  const r = DRINK_RECIPES[did];
                  const ok = checkRecipeStock(business, did).canCraft;
                  const active = craftDrinkId === did;
                  return (
                    <button
                      key={did}
                      onClick={() => {
                        setCraftDrinkId(did);
                        setCraftProgress(0);
                        sceneRef.current?.showCounterCup(null);
                      }}
                      className={`rounded-xl px-2 py-1 text-left text-[11px] font-bold transition ${
                        active
                          ? 'bg-amber-400 text-slate-950'
                          : ok
                          ? 'bg-white/10 text-slate-100 hover:bg-white/20'
                          : 'bg-white/5 text-slate-500'
                      }`}
                    >
                      <div className="truncate">
                        {r.emoji} {r.nameEn.split(' ')[0]}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-1.5 grid grid-cols-2 gap-1 text-[11px]">
                <button
                  onClick={() => setCraftTemp((t) => (t === 'hot' ? 'iced' : 'hot'))}
                  className="rounded-lg bg-white/10 py-1 font-bold hover:bg-white/20"
                >
                  {craftTemp === 'iced' ? '🧊 Iced' : '🔥 Hot'}
                </button>
                <button
                  onClick={() =>
                    setCraftSugar((s) => (s === 'regular' ? 'less_sugar' : 'regular'))
                  }
                  className="rounded-lg bg-white/10 py-1 font-bold hover:bg-white/20"
                >
                  {craftSugar === 'less_sugar' ? 'Less Sugar' : 'Regular'}
                </button>
              </div>

              {!craftStockCheck.canCraft ? (
                <button
                  onClick={() => {
                    sceneRef.current?.walkToZone('market');
                    showToast(
                      bilingual
                        ? `🧺 缺少 ${craftStockCheck.missing.map((m) => INGREDIENTS[m].nameZh).join('、')}，先去找 Ben 开口补货吧！`
                        : `🧺 Missing ${craftStockCheck.missing.map((m) => INGREDIENTS[m].nameEn).join(', ')} — let's restock at Ben's Market!`
                    );
                  }}
                  className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl bg-rose-500/85 py-2 px-2 text-[11px] font-black text-white hover:bg-rose-400 transition shadow"
                >
                  ⚠️ 缺 {craftStockCheck.missing.map((m) => INGREDIENTS[m].nameZh).join('/')} · 去市场进货 →
                </button>
              ) : (
                <button
                  onClick={handleCraftStepClick}
                  className={`mt-2 flex w-full items-center justify-center gap-1 rounded-xl py-2 text-xs font-black transition ${
                    craftProgress === 3
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 shadow-lg animate-pulse'
                      : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {currentCraftAction.verbEn}
                  {bilingual ? ` · ${currentCraftAction.verbZh}` : ''}
                </button>
              )}

              {/* Errand #1 Quick Pack Button: Pack 1 Hot Latte for Ben -> +$12 & 🔑 Farm Key! */}
              {questState.statuses.q1_ben_latte !== 'completed' &&
                !questState.bag.includes('hot_latte_parcel') && (
                  <button
                    onClick={handlePackLatteForBen}
                    className="mt-1.5 w-full rounded-xl border border-amber-300/40 bg-amber-500/15 py-1.5 px-2 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25 transition"
                  >
                    ☕ 打包热拿铁送 Ben (赢$12+🔑农场钥匙)
                  </button>
                )}
            </div>
          )}
        </>
      )}

      {/* ==================== COMPACT FARM SEED STRIP (ONLY when Farm is unlocked!) ==================== */}
      {currentZone === 'farm' && business.unlockedAreas.includes('farm') && !activeNpc && (
        <div className="pointer-events-auto fixed bottom-4 left-1/2 z-20 -translate-x-1/2 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-emerald-400/30 bg-slate-900/86 px-3 py-2 backdrop-blur-md shadow-2xl max-w-[94vw]">
          <span className="text-[11px] font-bold text-emerald-300 mr-1">
            🌱 Seeds (click 3D plots):
          </span>
          {(Object.keys(CROPS) as CropId[]).map((cid) => {
            const c = CROPS[cid];
            const active = selectedCrop === cid;
            return (
              <button
                key={cid}
                onClick={() => setSelectedCrop(cid)}
                className={`rounded-xl px-2.5 py-1 text-xs font-bold transition ${
                  active
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {c.emoji} {c.nameEn.split(' ')[0]} ${c.seedCost}
              </button>
            );
          })}
          <div className="mx-1 h-4 w-px bg-white/15" />
          {business.plots.map((p) => {
            const sec =
              p.stage === 'watered' && p.readyAt
                ? Math.max(0, Math.ceil((p.readyAt - nowTick) / 1000))
                : 0;
            return (
              <button
                key={p.id}
                onClick={() => handlePlotInteract(p.id)}
                className={`rounded-xl px-2 py-1 text-[11px] font-bold transition ${
                  p.stage === 'ready'
                    ? 'bg-amber-400 text-slate-950 animate-pulse'
                    : p.stage === 'sown'
                    ? 'bg-sky-500/30 text-sky-200'
                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                }`}
              >
                #{p.id + 1}{' '}
                {p.stage === 'empty'
                  ? 'Sow'
                  : p.stage === 'sown'
                  ? '💧Water'
                  : p.stage === 'watered'
                  ? `${sec}s`
                  : '✨Harvest'}
              </button>
            );
          })}
        </div>
      )}

      {/* ==================== PROXIMITY INTERACTION PROMPT (Explore Mode) ==================== */}
      {!activeNpc && nearbyLabel && nearby?.kind === 'npc' && (
        <div className="pointer-events-auto fixed bottom-20 left-1/2 z-20 -translate-x-1/2">
          <button
            onClick={() => openNpcTalk(nearby.npcId)}
            className="flex items-center gap-2 rounded-2xl border border-amber-300/60 bg-slate-950/90 px-4 py-2.5 text-xs font-black text-white shadow-2xl hover:bg-slate-900 transition"
          >
            <MessageCircle className="h-4 w-4 text-amber-300" />
            <span>
              [E] Talk to {nearbyLabel.name} · {nearbyLabel.verb}
              {bilingual ? ` (${nearbyLabel.zh})` : ''}
            </span>
          </button>
        </div>
      )}

      {/* Explore Mode Walk Hint & Mobile Virtual Joystick */}
      {!activeNpc && (
        <>
          {!cleanRecordMode && (
            <div className="pointer-events-none fixed bottom-3 left-3 z-10 hidden sm:flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50/88 px-3.5 py-1.5 text-[11px] font-bold text-amber-950 backdrop-blur-sm shadow-md">
              <Compass className="h-3.5 w-3.5 text-emerald-600" />
              <span>
                Click Ground or WASD · Drag Orbit · Click 🐱 Mochi
                {bilingual ? '（点地行走 · 点橘猫复盘）' : ''}
              </span>
            </div>
          )}
          <div className="sm:hidden">
            <VirtualJoystick
              onMove={(x, y) => sceneRef.current?.setJoystick(x, y)}
            />
          </div>
        </>
      )}

      {/* ==================== UNIFIED DIALOGUE BAR (FSM + PINNED NPC + SHOP CAT MOCHI!) ==================== */}
      {activeNpc && activeDialogueConfig && (
        <VillageDialogueBar
          npcName={activeDialogueConfig.name}
          npcBadgeEn={activeDialogueConfig.badgeEn}
          npcBadgeZh={activeDialogueConfig.badgeZh}
          voiceProfile={activeNpc}
          anchors={dialogueAnchors}
          contextDesc={
            activeNpc === 'ben'
              ? `Buying ingredients from Uncle Ben at Ben's Market. Stock: beans=${business.inventory.beans}, milk=${business.inventory.milk}, oat_milk=${business.inventory.oat_milk}, cups=${business.inventory.cups}.`
              : activeNpc === 'rose'
              ? 'Chatting with farmer neighbor Rose by your farm fence about growing coffee beans and watering.'
              : activeNpc === 'leo'
              ? `Casual small talk with neighbor Leo: ${currentLeoTopic.topicPrompt}`
              : `Serving coffee shop customer ${customerEvent.customer.name}: ${customerEvent.situationZh}`
          }
          messages={activeDialogueConfig.messages}
          hint={activeDialogueConfig.hint}
          priorSkillAssists={
            activeNpc === 'customer' &&
            learning.skills[customerEvent.targetSkillId]?.status === 'assisted'
              ? 1
              : 0
          }
          gentleTip={gentleTip}
          onDismissTip={() => setGentleTip(null)}
          apiConfig={apiConfig}
          bilingual={bilingual}
          isSending={isSending}
          retryingSkillLabel={
            activeNpc === 'customer' &&
            learning.skills[customerEvent.targetSkillId]?.suspectedWeakness
              ? `Retry: ${LANGUAGE_SKILLS[customerEvent.targetSkillId].titleZh}`
              : null
          }
          actionBanner={activeDialogueConfig.actionBanner}
          onSendUserText={handleSendToActiveNpc}
          onNpcSpeakingChange={(speaking) =>
            sceneRef.current?.setActorSpeaking(activeNpc, speaking)
          }
          onNpcAudioStart={() => {
            const p = pendingNpcReactionRef.current;
            if (p && p.npc === activeNpc) {
              pendingNpcReactionRef.current = null;
              sceneRef.current?.triggerActorReaction(p.npc, p.action, p.mood);
            } else {
              sceneRef.current?.triggerActorReaction(activeNpc, 'wave', 'happy');
            }
          }}
          onMochiReact={() => sceneRef.current?.triggerMochiReaction('💡', '#fb923c')}
          onMochiWhisperActiveChange={(active) =>
            sceneRef.current?.setWhisperingToMochi(active)
          }
          onClose={closeNpcTalk}
        />
      )}

      {/* ==================== MODAL 1: SHOP UPGRADES ==================== */}
      {showUpgradesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-white/15 bg-slate-900 p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-black text-amber-300">
                <TrendingUp className="h-5 w-5" /> Shop Upgrades
                {bilingual ? ' · 店铺升级' : ''}
              </h3>
              <button
                onClick={() => setShowUpgradesModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mb-3 space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wide text-emerald-300">
                🪓 Village Expansion {bilingual ? '· 一步步砍树开拓' : ''}
              </div>
              {VILLAGE_EXPANSIONS.map((exp) => {
                const owned = business.unlockedAreas.includes(exp.areaId);
                const canAfford = business.coins >= exp.cost;
                return (
                  <div
                    key={exp.areaId}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-white">
                        {exp.emoji} {exp.titleEn}
                      </div>
                      <div className="text-[11px] text-slate-300">
                        {bilingual ? exp.descZh : exp.descEn}
                      </div>
                    </div>
                    {owned ? (
                      <span className="flex items-center gap-1 rounded-xl bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Open
                      </span>
                    ) : (
                      <button
                        onClick={() => {
                          setShowUpgradesModal(false);
                          handleUnlockArea(exp.areaId);
                        }}
                        disabled={!canAfford}
                        className={`rounded-xl px-3 py-1.5 text-xs font-black ${
                          canAfford
                            ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                            : 'bg-slate-700 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        ${exp.cost}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mb-2 text-[11px] font-black uppercase tracking-wide text-amber-300">
              ⚙️ Shop Equipment {bilingual ? '· 咖啡店设备' : ''}
            </div>
            <div className="space-y-2.5">
              {SHOP_UPGRADES.map((u) => {
                const owned = business.unlockedUpgrades.includes(u.id);
                const canAfford = business.coins >= u.cost;
                return (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-white">
                        {u.emoji} {u.nameEn}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        +${u.priceBonus}/cup {bilingual ? `· ${u.descZh}` : ''}
                      </div>
                    </div>
                    {owned ? (
                      <span className="flex items-center gap-1 rounded-xl bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Owned
                      </span>
                    ) : (
                      <button
                        onClick={() => handleBuyUpgrade(u.id)}
                        disabled={!canAfford}
                        className={`rounded-xl px-3 py-1.5 text-xs font-black ${
                          canAfford
                            ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                            : 'bg-slate-700 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        ${u.cost}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
              <span className="text-xs text-slate-400">
                Revenue: ${business.totalRevenue.toFixed(1)} · Cups: {business.totalOrdersServed}
              </span>
              <button
                onClick={handleResetAll}
                className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-500/15"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL 2: SPEAKING SKILLS & VILLAGE MEMORY ==================== */}
      {showLearningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[82vh] overflow-y-auto rounded-3xl border border-white/15 bg-slate-900 p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-black text-sky-300">
                <Award className="h-5 w-5" /> Speaking Skills & Memory
              </h3>
              <button
                onClick={() => setShowLearningModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {villageMemory.length > 0 && (
              <div className="mb-3 rounded-2xl border border-sky-400/25 bg-sky-500/10 p-3">
                <div className="text-xs font-bold text-sky-300">
                  🧠 Village Memory {bilingual ? '（邻居记住的日常）' : ''}
                </div>
                <ul className="mt-1 space-y-1 text-[11px] text-slate-200">
                  {villageMemory.slice(-4).map((m, i) => (
                    <li key={i}>• {m}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              {(Object.keys(LANGUAGE_SKILLS) as LanguageSkillId[]).map((id) => {
                const spec = LANGUAGE_SKILLS[id];
                const rec = learning.skills[id];
                const statusBadge: Record<string, { label: string; cls: string }> = {
                  to_learn: { label: 'New', cls: 'bg-slate-700 text-slate-300' },
                  exposed: { label: 'Seen', cls: 'bg-sky-500/20 text-sky-300' },
                  assisted: { label: 'Assisted', cls: 'bg-amber-500/20 text-amber-300' },
                  independent: { label: 'Mastered ✓', cls: 'bg-emerald-500/25 text-emerald-300' },
                };
                const badge = statusBadge[rec.status];
                return (
                  <div
                    key={id}
                    className="rounded-2xl border border-white/10 bg-white/5 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        {spec.titleZh}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {rec.suspectedWeakness && rec.status !== 'independent' && (
                          <span className="rounded-md bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-200">
                            Will Retry
                          </span>
                        )}
                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-300">
                      <span>{spec.exampleEn}</span>
                      <button
                        onClick={() => speakEnglish(spec.exampleEn, apiConfig.speechRate)}
                        className="shrink-0 rounded-lg bg-white/10 p-1 hover:bg-white/20"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL 3: CHOP WOODS / USE KEY EXPANSION CONFIRM ==================== */}
      {pendingExpansion && (() => {
        const spec = VILLAGE_EXPANSIONS.find((e) => e.areaId === pendingExpansion)!;
        const hasKey = Boolean(spec.keyItemId && questState.bag.includes(spec.keyItemId));
        const canAfford = hasKey || business.coins >= spec.cost;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-3xl border border-emerald-400/35 bg-slate-900 p-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-emerald-300">
                  {hasKey ? '🔑' : '🪓'} {spec.titleEn}
                </h3>
                <button
                  onClick={() => setPendingExpansion(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-200">{spec.descEn}</p>
              {bilingual && (
                <p className="mt-1 text-xs text-slate-400">{spec.descZh}</p>
              )}
              <div className="mt-4 flex items-center justify-between rounded-2xl bg-white/5 px-3 py-2 text-xs">
                <span className="text-slate-300">Unlock Cost:</span>
                <span className="font-black text-amber-300">
                  {hasKey ? '🔑 FREE with Key!' : `$${spec.cost} (You have $${business.coins.toFixed(1)})`}
                </span>
              </div>
              <button
                onClick={() => handleUnlockArea(pendingExpansion)}
                disabled={!canAfford}
                className={`mt-4 w-full rounded-2xl py-2.5 text-xs font-black transition ${
                  canAfford
                    ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300 shadow-lg'
                    : 'bg-slate-700 text-slate-400 cursor-not-allowed'
                }`}
              >
                {hasKey
                  ? `🔑 Use Key & Unlock FREE!`
                  : canAfford
                  ? `🪓 Clear Woods Now (-$${spec.cost})`
                  : `Need $${roundMoney(spec.cost - business.coins).toFixed(1)} more (or earn Key via Quest!)`}
              </button>
            </div>
          </div>
        );
      })()}
      {/* ==================== MODAL 4: END-OF-DAY CASH REGISTER & SPEAKING RECAP ==================== */}
      {daySummary && (
        <DaySummaryModal
          stats={daySummary}
          business={business}
          bilingual={bilingual}
          speechRate={apiConfig.speechRate}
          onOpenMochiDebrief={() => setShowMochiDebrief(true)}
          onStartNextDay={handleStartNextDay}
        />
      )}

      {/* ==================== MODAL 5: INTERACTIVE MOCHI DEBRIEF ==================== */}
      {showMochiDebrief && (
        <MochiDebriefModal
          apiConfig={apiConfig}
          logs={spokenLogs}
          onClaimPracticeReward={() => {
            const res = awardDebriefBonus(businessRef.current);
            commitBusiness(res.state);
            triggerCoinPopup('🐾 +$2.0');
            sceneRef.current?.triggerMochiReaction('🐾', '#34d399');
          }}
          onClose={() => setShowMochiDebrief(false)}
        />
      )}
      {/* ==================== MODAL 6: CHARACTER NEURAL VOICE CUSTOMIZER ==================== */}
      {showVoiceSettings && (
        <VoiceSettingsModal onClose={() => setShowVoiceSettings(false)} />
      )}

      {/* ==================== MODAL 7: VILLAGE QUESTS & KEY BAG ==================== */}
      {showQuestBag && (
        <QuestBagModal
          questState={questState}
          bilingual={bilingual}
          onJumpToQuestHint={(qid) => {
            const zoneMap: Record<string, EntrepreneurZone> = {
              q1_ben_latte: 'market',
              q2_rose_basket: 'farm',
              q3_leo_glasses: 'square',
              q4_mia_bakery: 'bakery',
              q5_emma_grant: 'square',
              q6_gus_pier: 'pier',
            };
            const target = zoneMap[qid] ?? 'shop';
            sceneRef.current?.walkToZone(target);
            if (!business.unlockedAreas.includes(target) && target !== 'shop' && target !== 'market') {
              setPendingExpansion(target as 'farm' | 'square' | 'bakery' | 'pier');
            }
          }}
          onClose={() => setShowQuestBag(false)}
        />
      )}
    </div>
  );
};
