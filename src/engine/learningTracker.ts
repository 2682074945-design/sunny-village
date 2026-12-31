// 轻量语言掌握状态与薄弱点追踪器
// 严格遵循产品共识：
// 1. 记录 4 种状态：to_learn → exposed → assisted → independent
// 2. 单次出错或求助只标记为「疑似薄弱点 (suspectedWeakness)」，不武断贴标签
// 3. 供动态事件生成器在后续营业中自然复现对应场景，直到玩家独立完成一次表达

export type LanguageSkillId =
  | 'ask_price_negotiate'
  | 'ask_freshness_qty'
  | 'confirm_custom_order'
  | 'suggest_substitute'
  | 'clarify_misheard'
  | 'handle_rush_issue'
  | 'farm_chat'
  | 'daily_small_talk';

export type SkillMasteryStatus =
  | 'to_learn'
  | 'exposed'
  | 'assisted'
  | 'independent';

export interface LanguageSkillSpec {
  id: LanguageSkillId;
  titleZh: string;
  exampleEn: string;
  exampleZh: string;
  contextZone: 'market' | 'shop' | 'farm' | 'square';
}

export interface SkillProgressRecord {
  skillId: LanguageSkillId;
  status: SkillMasteryStatus;
  suspectedWeakness: boolean;
  exposures: number;
  independentHits: number;
  lastTipEn?: string;
  lastTipZh?: string;
  updatedAt: number;
}

export interface LearningTrackerState {
  skills: Record<LanguageSkillId, SkillProgressRecord>;
  recentNotes: {
    id: string;
    skillId: LanguageSkillId;
    tipEn: string;
    tipZh: string;
    createdAt: number;
  }[];
}

export const LANGUAGE_SKILLS: Record<LanguageSkillId, LanguageSkillSpec> = {
  ask_price_negotiate: {
    id: 'ask_price_negotiate',
    titleZh: '进货问价与讲价',
    exampleEn: 'Can you give me a small discount if I buy more?',
    exampleZh: '如果我多买一点，能给点折扣吗？',
    contextZone: 'market',
  },
  ask_freshness_qty: {
    id: 'ask_freshness_qty',
    titleZh: '确认原料新鲜度与数量',
    exampleEn: 'Are these beans fresh today? I need three packs.',
    exampleZh: '今天的豆子新鲜吗？我需要三包。',
    contextZone: 'market',
  },
  confirm_custom_order: {
    id: 'confirm_custom_order',
    titleZh: '确认冷热/甜度等定制需求',
    exampleEn: 'Sure! Hot or iced, and less sugar?',
    exampleZh: '好的！要热的还是冰的，需要少糖吗？',
    contextZone: 'shop',
  },
  suggest_substitute: {
    id: 'suggest_substitute',
    titleZh: '缺货时礼貌推荐替代品',
    exampleEn: 'Sorry, we are out of oat milk. Would you like fresh milk instead?',
    exampleZh: '抱歉燕麦奶卖完了，换鲜奶可以吗？',
    contextZone: 'shop',
  },
  clarify_misheard: {
    id: 'clarify_misheard',
    titleZh: '没听清时礼貌复核订单',
    exampleEn: 'Sorry, could you say that again? Did you say iced latte?',
    exampleZh: '不好意思能再说一遍吗？您刚才说的是冰拿铁吗？',
    contextZone: 'shop',
  },
  handle_rush_issue: {
    id: 'handle_rush_issue',
    titleZh: '安抚赶时间顾客/处理小状况',
    exampleEn: 'No worries, I will make it right away for you!',
    exampleZh: '别担心，我马上立刻给您做！',
    contextZone: 'shop',
  },
  farm_chat: {
    id: 'farm_chat',
    titleZh: '农场劳作交流与请教',
    exampleEn: 'I am growing coffee beans. Any tips for watering?',
    exampleZh: '我在种咖啡豆，浇水有什么小技巧吗？',
    contextZone: 'farm',
  },
  daily_small_talk: {
    id: 'daily_small_talk',
    titleZh: '日常打招呼与周末寒暄',
    exampleEn: 'My weekend was great! I went to the park and rested.',
    exampleZh: '我周末过得很棒！去了公园还休息了一下。',
    contextZone: 'square',
  },
};

const STORAGE_KEY = 'lingo_entrepreneur_learning_v1';

export function createInitialLearningState(): LearningTrackerState {
  const skills = {} as Record<LanguageSkillId, SkillProgressRecord>;
  for (const id of Object.keys(LANGUAGE_SKILLS) as LanguageSkillId[]) {
    skills[id] = {
      skillId: id,
      status: 'to_learn',
      suspectedWeakness: false,
      exposures: 0,
      independentHits: 0,
      updatedAt: Date.now(),
    };
  }
  return { skills, recentNotes: [] };
}

export function loadLearningState(): LearningTrackerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialLearningState();
    const parsed = JSON.parse(raw) as Partial<LearningTrackerState>;
    const base = createInitialLearningState();
    return {
      skills: { ...base.skills, ...(parsed.skills ?? {}) },
      recentNotes: Array.isArray(parsed.recentNotes) ? parsed.recentNotes : [],
    };
  } catch {
    return createInitialLearningState();
  }
}

export function saveLearningState(state: LearningTrackerState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function resetLearningState(): LearningTrackerState {
  const fresh = createInitialLearningState();
  saveLearningState(fresh);
  return fresh;
}

/** 玩家在当前场景中接触到了某个表达（或按需查看了提示） */
export function recordSkillAttempt(
  state: LearningTrackerState,
  params: {
    skillId: LanguageSkillId;
    usedHelp: boolean;
    succeeded: boolean;
    tipEn?: string;
    tipZh?: string;
  }
): LearningTrackerState {
  const { skillId, usedHelp, succeeded, tipEn, tipZh } = params;
  const prev = state.skills[skillId];
  const now = Date.now();

  let nextStatus: SkillMasteryStatus = prev.status;
  let suspectedWeakness = prev.suspectedWeakness;
  let independentHits = prev.independentHits;

  if (succeeded && !usedHelp) {
    independentHits += 1;
    nextStatus = 'independent';
    suspectedWeakness = false;
  } else if (succeeded && usedHelp) {
    if (nextStatus !== 'independent') {
      nextStatus = 'assisted';
    }
    // 借助提示完成，记为疑似薄弱点，后续动态事件自然安排一次独立复现验证
    suspectedWeakness = true;
  } else {
    if (nextStatus === 'to_learn') {
      nextStatus = 'exposed';
    }
    suspectedWeakness = true;
  }

  const updatedRecord: SkillProgressRecord = {
    ...prev,
    status: nextStatus,
    suspectedWeakness,
    exposures: prev.exposures + 1,
    independentHits,
    lastTipEn: tipEn || prev.lastTipEn,
    lastTipZh: tipZh || prev.lastTipZh,
    updatedAt: now,
  };

  let recentNotes = state.recentNotes;
  if (tipEn && tipZh) {
    const deduped = recentNotes.filter(
      (n) => n.tipEn.toLowerCase() !== tipEn.toLowerCase()
    );
    recentNotes = [
      {
        id: `${skillId}-${now}`,
        skillId,
        tipEn,
        tipZh,
        createdAt: now,
      },
      ...deduped,
    ].slice(0, 12);
  }

  const next: LearningTrackerState = {
    skills: {
      ...state.skills,
      [skillId]: updatedRecord,
    },
    recentNotes,
  };
  saveLearningState(next);
  return next;
}

/** 供动态事件生成器挑出当前最值得自然复现的咖啡店语言点 */
export function getPriorityShopSkill(
  state: LearningTrackerState
): LanguageSkillId | null {
  const shopSkills: LanguageSkillId[] = [
    'suggest_substitute',
    'confirm_custom_order',
    'clarify_misheard',
    'handle_rush_issue',
  ];

  // 1. 优先复现「疑似薄弱点」且尚未独立掌握的表达
  const suspected = shopSkills.find(
    (id) => state.skills[id].suspectedWeakness && state.skills[id].status !== 'independent'
  );
  if (suspected) return suspected;

  // 2. 其次找尚未接触的表达
  const unlearned = shopSkills.find((id) => state.skills[id].status === 'to_learn');
  if (unlearned) return unlearned;

  return null;
}
