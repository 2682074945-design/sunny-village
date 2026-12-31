import {
  BusinessState,
  CraftedDrink,
  DrinkId,
  DRINK_RECIPES,
  checkRecipeStock,
} from '../engine/businessEngine';
import {
  getPriorityShopSkill,
  LanguageSkillId,
  LearningTrackerState,
} from '../engine/learningTracker';

export interface CustomerPersona {
  id: string;
  name: string;
  roleZh: string;
  shirtHex: number;
  hairHex: number;
  skinHex: number;
}

export interface CustomerOrderEvent {
  eventId: string;
  eventTagZh: string;
  /** 告知老板当前发生了什么业务情境（随时可见，不强迫背诵） */
  situationZh: string;
  customer: CustomerPersona;
  targetSkillId: LanguageSkillId;
  /** 顾客最初想要的饮品 */
  requestedDrink: CraftedDrink;
  /** 如果缺货，顾客愿意接受的替代饮品（供确定性校验） */
  acceptableSubstitute?: DrinkId;
  /** 顾客开场英文 & 中文 */
  openingEn: string;
  openingZh: string;
  /** 按需脚手架：只有玩家卡壳点击提示才展示 */
  onDemandHint: {
    keywords: string[];
    clozeEn: string;
    fullEn: string;
    fullZh: string;
  };
  /** 顾客性格 prompt 补充 */
  personaPrompt: string;
}

const PERSONAS: CustomerPersona[] = [
  {
    id: 'chloe',
    name: 'Chloe',
    roleZh: '附近设计师',
    shirtHex: 0xec4899,
    hairHex: 0x3b2314,
    skinHex: 0xf4c7a1,
  },
  {
    id: 'liam',
    name: 'Liam',
    roleZh: '赶早会的程序员',
    shirtHex: 0x2563eb,
    hairHex: 0x1e293b,
    skinHex: 0xe8b892,
  },
  {
    id: 'maya',
    name: 'Maya',
    roleZh: '常客插画师',
    shirtHex: 0x10b981,
    hairHex: 0x7c2d12,
    skinHex: 0xdba47c,
  },
  {
    id: 'noah',
    name: 'Noah',
    roleZh: '街角书店老板',
    shirtHex: 0xd97706,
    hairHex: 0x451a03,
    skinHex: 0xf0c098,
  },
  {
    id: 'sofia',
    name: 'Sofia',
    roleZh: '晨跑爱好者',
    shirtHex: 0x8b5cf6,
    hairHex: 0x111827,
    skinHex: 0xebb995,
  },
];

let eventCounter = 1;

function pickPersona(excludeId?: string): CustomerPersona {
  const pool = PERSONAS.filter((p) => p.id !== excludeId);
  return pool[Math.floor(Math.random() * pool.length)] ?? PERSONAS[0];
}

/**
 * 动态经营事件生成器：
 * 结合「当前真实库存状态」+「语言薄弱点追踪器」，生成自然合理的咖啡店顾客事件。
 * 绝不让同一句台本原地重演 3 遍，而是换人换情境自然复现薄弱表达。
 */
export function generateNextCustomerEvent(
  business: BusinessState,
  learning: LearningTrackerState,
  lastCustomerId?: string
): CustomerOrderEvent {
  const customer = pickPersona(lastCustomerId);
  const id = `evt-${Date.now()}-${eventCounter++}`;

  const oatStock = business.inventory.oat_milk ?? 0;
  const syrupStock = business.inventory.syrup ?? 0;
  const prioritySkill = getPriorityShopSkill(learning);

  // 情境 A：真实缺燕麦奶时，高概率触发「缺货推荐替代品」真实经营事件！
  if (
    oatStock === 0 &&
    (prioritySkill === 'suggest_substitute' || Math.random() < 0.55)
  ) {
    return {
      eventId: id,
      eventTagZh: '缺货应变 · 推荐替代',
      situationZh: `${customer.name} 想点一杯热燕麦拿铁，但你店里燕麦奶刚好用完了！你可以礼貌说明缺货并推荐「经典拿铁」或「冰美式」，或者先去农场/市场补货。`,
      customer,
      targetSkillId: 'suggest_substitute',
      requestedDrink: { drinkId: 'oat_latte', temp: 'hot', sugar: 'regular' },
      acceptableSubstitute: 'latte',
      openingEn: 'Hi boss! Could I get a hot oat milk latte, please?',
      openingZh: '老板你好！请给我一杯热燕麦拿铁。',
      onDemandHint: {
        keywords: ['out of oat milk', 'regular milk', 'instead'],
        clozeEn: 'Sorry, we are [out of] oat milk. Is [regular milk] okay instead?',
        fullEn: 'Sorry, we are out of oat milk. Would you like a classic latte instead?',
        fullZh: '不好意思燕麦奶用完了，换成经典鲜奶拿铁可以吗？',
      },
      personaPrompt:
        'You wanted a Hot Oat Milk Latte, but you are flexible. If the shop owner politely tells you oat milk is sold out and suggests a Classic Latte or Iced Americano, happily agree to switch and set accepted_substitute_drink_id to "latte" (or "iced_americano" if they suggested it) and order_confirmed=true.',
    };
  }

  // 情境 B：优先复现「没听清复核订单」
  if (prioritySkill === 'clarify_misheard') {
    const canMint = checkRecipeStock(business, 'mint_mocha').canCraft;
    const drinkId: DrinkId = canMint && syrupStock > 0 ? 'mint_mocha' : 'iced_americano';
    const recipe = DRINK_RECIPES[drinkId];
    return {
      eventId: id,
      eventTagZh: '街边有点吵 · 复核订单',
      situationZh: `外面刚过一辆卡车有点吵，${customer.name} 语速很快地报了单。请礼貌确认对方要的是不是「${recipe.nameZh} · 冰 · 少糖」。`,
      customer,
      targetSkillId: 'clarify_misheard',
      requestedDrink: { drinkId, temp: 'iced', sugar: 'less_sugar' },
      openingEn:
        drinkId === 'mint_mocha'
          ? 'Hey! Um—*truck passes*—one iced mint latte, less sugar, to go!'
          : 'Hey! *bus honks*—iced americano, less sugar, please!',
      openingZh:
        drinkId === 'mint_mocha'
          ? '嘿！（卡车开过）……冰薄荷拿铁、少糖、带走！'
          : '嘿！（公交按喇叭）……冰美式、少糖、谢谢！',
      onDemandHint: {
        keywords: ['say that again', 'iced', 'less sugar'],
        clozeEn: 'Sorry, could you [say that again]? One [iced] drink, [less sugar]?',
        fullEn: `Sorry, it was loud! Did you say an iced ${recipe.nameEn.toLowerCase()} with less sugar?`,
        fullZh: `不好意思刚才有点吵！您说的是冰的${recipe.nameZh}、少糖对吗？`,
      },
      personaPrompt: `A loud truck passed while you spoke. You actually want an Iced ${recipe.nameEn} with Less Sugar. If the owner asks you to repeat or confirms the drink/ice/sugar, clearly confirm it and set order_confirmed=true.`,
    };
  }

  // 情境 C：优先复现「赶时间/安抚」
  if (prioritySkill === 'handle_rush_issue') {
    const drinkId: DrinkId = oatStock > 0 ? 'oat_latte' : 'iced_americano';
    const recipe = DRINK_RECIPES[drinkId];
    return {
      eventId: id,
      eventTagZh: '早高峰加急单',
      situationZh: `${customer.name} 5 分钟后就要开会，非常着急，想要一杯「${recipe.nameZh}（冰）」。先安抚一下对方说马上做好，再快速出杯！`,
      customer,
      targetSkillId: 'handle_rush_issue',
      requestedDrink: { drinkId, temp: 'iced', sugar: 'regular' },
      openingEn:
        `Oh man, my meeting starts in five minutes! Can you make an iced ${recipe.nameEn.toLowerCase()} super fast?`,
      openingZh: `天哪我五分钟后就要开会了！能超快给我做一杯冰${recipe.nameZh}吗？`,
      onDemandHint: {
        keywords: ['No worries', 'right away', 'one minute'],
        clozeEn: '[No worries]! I will make it [right away] for you.',
        fullEn: 'No worries! I will make your iced coffee right away.',
        fullZh: '别着急！我马上立刻给您做这杯冰咖啡。',
      },
      personaPrompt: `You are in a rush for a meeting in 5 minutes and want an Iced ${recipe.nameEn} (regular sugar). If the owner reassures you warmly (e.g. right away / no worries / coming right up), feel relieved and set order_confirmed=true.`,
    };
  }

  // 情境 D（默认最核心日常）：确认定制要求（冷热 + 甜度；解锁秘方后高概率点 $12 蜂蜜拿铁！）
  const candidatePool: DrinkId[] = business.honeyRecipeUnlocked
    ? ['honey_latte', 'honey_latte', 'latte', 'iced_americano']
    : oatStock > 0
    ? ['latte', 'oat_latte', 'iced_americano']
    : ['latte', 'iced_americano'];
  const chosenDrink =
    candidatePool[Math.floor(Math.random() * candidatePool.length)];
  const wantTemp = chosenDrink === 'iced_americano' ? 'iced' : Math.random() < 0.5 ? 'hot' : 'iced';
  const wantSugar = Math.random() < 0.55 ? 'less_sugar' : 'regular';
  const recipe = DRINK_RECIPES[chosenDrink];

  return {
    eventId: id,
    eventTagZh: '日常点单 · 确认细节',
    situationZh: `${customer.name} 走进店里想点「${recipe.nameZh}」，但还没说要热的还是冰的、要不要少糖。作为老板，问清楚对方偏好后再去吧台制作！`,
    customer,
    targetSkillId: 'confirm_custom_order',
    requestedDrink: { drinkId: chosenDrink, temp: wantTemp, sugar: wantSugar },
    openingEn: `Morning! Your shop smells amazing. Can I get a ${recipe.nameEn.toLowerCase()}?`,
    openingZh: `早安！你店里好香啊，我能点一杯${recipe.nameZh}吗？`,
    onDemandHint: {
      keywords: ['Hot or iced', 'sugar', 'coming right up'],
      clozeEn: 'Sure! [Hot or iced]? And is [regular sugar] okay?',
      fullEn: 'Sure! Would you like it hot or iced, and how about the sugar?',
      fullZh: '没问题！您要热的还是冰的，甜度要正常还是少糖？',
    },
    personaPrompt: `You walked into the player's cozy coffee shop wanting a ${recipe.nameEn}. You have NOT told them your temperature or sugar preference yet! Your true preference is: ${wantTemp === 'iced' ? 'ICED' : 'HOT'} and ${wantSugar === 'less_sugar' ? 'LESS SUGAR' : 'REGULAR SUGAR'}. When the owner asks about hot/iced or sugar (or confirms), clearly tell them your exact preference (${wantTemp}, ${wantSugar}) and set order_confirmed=true.`,
  };
}

export interface SmallTalkTopic {
  id: string;
  tagEn: string;
  tagZh: string;
  openingEn: string;
  openingZh: string;
  topicPrompt: string;
  hint: {
    keywords: string[];
    clozeEn: string;
    fullEn: string;
    fullZh: string;
  };
}

export const SMALL_TALK_TOPICS: SmallTalkTopic[] = [
  {
    id: 'weekend',
    tagEn: 'Weekend Chat',
    tagZh: '聊周末去哪了',
    openingEn: 'Hey neighbor! How was your weekend? Did you go anywhere fun?',
    openingZh: '嗨邻居！周末过得怎么样？有去哪里玩吗？',
    topicPrompt: 'Asking the player how their weekend was and where they went.',
    hint: {
      keywords: ['weekend', 'park', 'stayed home', 'movie'],
      clozeEn: 'It was [great]! I went to the [park] and rested.',
      fullEn: 'It was great! I went to the park and watched a movie.',
      fullZh: '过得很棒！我去了公园，还看了场电影。',
    },
  },
  {
    id: 'weather',
    tagEn: 'Sunny Weather',
    tagZh: '聊今天天气',
    openingEn: 'Hi boss! Lovely sunny weather today, right? How is your coffee shop going?',
    openingZh: '嗨老板！今天大晴天真舒服呀！咖啡店生意怎么样？',
    topicPrompt: 'Chatting casually about sunny weather and how the new coffee shop is going.',
    hint: {
      keywords: ['sunny', 'busy', 'coffee', 'great'],
      clozeEn: 'Yes, so [sunny]! My shop is getting [busy] today.',
      fullEn: 'Yes, so sunny today! My coffee shop is going great.',
      fullZh: '是啊今天超晴朗！我咖啡店生意很不错。',
    },
  },
  {
    id: 'evening',
    tagEn: 'After Work',
    tagZh: '聊今晚计划',
    openingEn: 'Hey! Working hard today! Any fun plans after you close the shop tonight?',
    openingZh: '嘿！今天好努力呀！晚上关店后有什么好玩儿的安排吗？',
    topicPrompt: 'Asking what the player plans to do tonight after closing the coffee shop.',
    hint: {
      keywords: ['cook dinner', 'walk', 'relax', 'music'],
      clozeEn: 'I plan to [cook dinner] and [relax] at home.',
      fullEn: 'I will cook a nice dinner and relax at home.',
      fullZh: '我打算做顿好吃的晚饭，在家好好放松。',
    },
  },
];

export const FARM_CHAT_INTRO = {
  openingEn: 'Morning! Growing fresh coffee beans today? Need a quick watering tip?',
  openingZh: '早安！今天在种新鲜咖啡豆吗？要不要听个浇水小技巧？',
  hint: {
    keywords: ['coffee beans', 'water', 'tip', 'thanks'],
    clozeEn: 'Yes, I am growing [beans]! Any [tip] for me?',
    fullEn: 'Yes, I am growing coffee beans! Any watering tip for me?',
    fullZh: '对，我在种咖啡豆！有什么浇水小技巧吗？',
  },
};

const MEMORY_KEY = 'lingo_village_memory_v1';

export function loadVillageMemory(): string[] {
  try {
    const raw = localStorage.getItem(MEMORY_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function appendVillageMemory(note: string): string[] {
  const clean = note.trim();
  if (!clean) return loadVillageMemory();
  const prev = loadVillageMemory().filter((x) => x !== clean);
  const next = [...prev, clean].slice(-8);
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
