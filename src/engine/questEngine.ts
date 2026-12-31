// 数据驱动的任务、跑腿、钥匙与秘方背包系统（借鉴 luzhenqian/overworld 解耦范式）
// 与 3D 渲染完全解耦，纯确定性状态流转，支撑 1 小时+ 顺畅游玩闭环！

export type BagItemId =
  | 'hot_latte_parcel'
  | 'farm_key'
  | 'berry_basket'
  | 'honey_recipe'
  | 'lost_glasses'
  | 'bakery_key'
  | 'croissant_box'
  | 'compass_charm'
  | 'pier_key'
  | 'golden_beans';

export interface BagItemSpec {
  id: BagItemId;
  emoji: string;
  nameEn: string;
  nameZh: string;
  descZh: string;
}

export const BAG_ITEMS: Record<BagItemId, BagItemSpec> = {
  hot_latte_parcel: {
    id: 'hot_latte_parcel',
    emoji: '☕',
    nameEn: "Ben's Hot Latte",
    nameZh: '给 Ben 的热拿铁',
    descZh: '趁热送到北边原料市场交给 Uncle Ben！',
  },
  farm_key: {
    id: 'farm_key',
    emoji: '🔑',
    nameEn: 'Rusty Farm Key',
    nameZh: '农场旧钥匙',
    descZh: '可免费打开西边树林，解锁阳光农场与 Rose！',
  },
  berry_basket: {
    id: 'berry_basket',
    emoji: '🧺',
    nameEn: "Rose's Berry Basket",
    nameZh: 'Rose 的浆果篮',
    descZh: '帮 Rose 送给中心广场的 Leo，开启广场并学秘方！',
  },
  honey_recipe: {
    id: 'honey_recipe',
    emoji: '📜',
    nameEn: 'Honey Latte Recipe',
    nameZh: '蜂蜜特调秘方',
    descZh: '解锁单杯 $12 高利润隐藏饮品 Honey Latte！',
  },
  lost_glasses: {
    id: 'lost_glasses',
    emoji: '👓',
    nameEn: "Leo's Lost Glasses",
    nameZh: 'Leo 丢失的眼镜',
    descZh: '在林边草丛里找到啦！快还给喷泉旁的 Leo！',
  },
  bakery_key: {
    id: 'bakery_key',
    emoji: '🔑',
    nameEn: 'Bakery Gate Key',
    nameZh: '烘焙坊木门钥匙',
    descZh: '可免费开拓东边林地，解锁 Mia 的街角烘焙坊！',
  },
  croissant_box: {
    id: 'croissant_box',
    emoji: '🥐',
    nameEn: 'Croissant Partner Box',
    nameZh: '可颂联名礼盒',
    descZh: '咖啡店升级为咖啡+甜点复合馆，每杯售价永久 +$3.5！',
  },
  compass_charm: {
    id: 'compass_charm',
    emoji: '🧭',
    nameEn: "Captain's Compass",
    nameZh: '老船长的黄铜罗盘',
    descZh: '在湖边芦苇旁捡到的珍贵罗盘，快交还给 Gus 船长！',
  },
  pier_key: {
    id: 'pier_key',
    emoji: '🔑',
    nameEn: 'Lakeside Pier Key',
    nameZh: '湖畔栈桥钥匙',
    descZh: '可免费修通南边栈桥，解锁阳光湖畔码头与老船长 Gus！',
  },
  golden_beans: {
    id: 'golden_beans',
    emoji: '🌟',
    nameEn: 'Golden Mountain Beans',
    nameZh: '稀缺蓝山黄金豆',
    descZh: '小镇传奇咖啡师荣誉见证！',
  },
};

export type QuestId =
  | 'q1_ben_latte'
  | 'q2_rose_basket'
  | 'q3_leo_glasses'
  | 'q4_mia_bakery'
  | 'q5_emma_grant'
  | 'q6_gus_pier';

export type QuestStatus = 'locked' | 'available' | 'active' | 'ready' | 'completed';

export interface QuestDefinition {
  id: QuestId;
  order: number;
  titleEn: string;
  titleZh: string;
  giverName: string;
  stepHintEn: string;
  stepHintZh: string;
  rewardTextZh: string;
  emoji: string;
}

export const VILLAGE_QUESTS: QuestDefinition[] = [
  {
    id: 'q1_ben_latte',
    order: 1,
    titleEn: 'Deliver a Hot Latte to Ben',
    titleZh: '跑腿：帮 Ben 送一杯热拿铁',
    giverName: 'Uncle Ben',
    stepHintEn: 'Pack 1 Hot Latte at Shop & bring it to Ben at Market!',
    stepHintZh: '在店里点「打包热拿铁给Ben」后送到北边市场交给 Ben',
    rewardTextZh: '+$12 & 🔑 免费解锁农场钥匙',
    emoji: '☕',
  },
  {
    id: 'q2_rose_basket',
    order: 2,
    titleEn: "Deliver Rose's Berry Basket",
    titleZh: '跑腿：帮 Rose 送草莓篮给 Leo',
    giverName: 'Rose',
    stepHintEn: 'Chat with Rose at Farm, then unlock & bring basket to Leo at Square!',
    stepHintZh: '在农场和 Rose 聊天拿篮子，开拓广场后送给 Leo',
    rewardTextZh: '+$10 & 📜 隐藏蜂蜜特调($12/杯)',
    emoji: '🧺',
  },
  {
    id: 'q3_leo_glasses',
    order: 3,
    titleEn: "Find Leo's Lost Glasses",
    titleZh: '寻宝：帮 Leo 找树林里丢失的眼镜',
    giverName: 'Leo',
    stepHintEn: 'Find the glowing 👓 near the west pine trees & return to Leo!',
    stepHintZh: '在西边松林附近捡起发光眼镜 👓 并还给广场的 Leo',
    rewardTextZh: '+$12 & 🔑 免费解锁东边烘焙坊钥匙',
    emoji: '👓',
  },
  {
    id: 'q4_mia_bakery',
    order: 4,
    titleEn: 'Croissant Partnership with Mia',
    titleZh: '商业合作：和烘焙师 Mia 谈甜点联名',
    giverName: 'Mia',
    stepHintEn: 'Unlock East Bakery & chat with Mia in English about pairing croissants!',
    stepHintZh: '开拓东边烘焙坊，用英文和 Mia 谈成可颂套餐合作',
    rewardTextZh: '+$15 · 每杯永久+$3.5 · 🔑 湖畔码头钥匙',
    emoji: '🥐',
  },
  {
    id: 'q5_emma_grant',
    order: 5,
    titleEn: 'Pitch Your Shop to Food Blogger Emma',
    titleZh: '奇遇：和神秘美食博主 Emma 聊开店故事',
    giverName: 'Emma',
    stepHintEn: 'Meet Emma at Fountain Square & tell her about Sunny Brew!',
    stepHintZh: '在中心广场偶遇美食家 Emma，用英文介绍你的小店故事',
    rewardTextZh: '💰 +$20 创业赞助金 & +8 口碑',
    emoji: '📸',
  },
  {
    id: 'q6_gus_pier',
    order: 6,
    titleEn: "Captain Gus's Compass & Travel Tales",
    titleZh: '终章：湖畔码头找罗盘 & 聊环球旅行',
    giverName: 'Captain Gus',
    stepHintEn: 'Unlock South Pier, pick up glowing 🧭 by lake & chat with Captain Gus!',
    stepHintZh: '开拓南边湖畔码头，捡起发光罗盘 🧭 交给老船长并聊旅行',
    rewardTextZh: '+$25 · +3 咖啡豆 · 🏆 传奇创始人',
    emoji: '🌊',
  },
];

export interface QuestProgressState {
  statuses: Record<QuestId, QuestStatus>;
  bag: BagItemId[];
  pickedWorldItems: ('lost_glasses' | 'compass_charm')[];
}

const QUEST_STORAGE_KEY = 'lingo_village_quests_v1';

export function createInitialQuestState(): QuestProgressState {
  return {
    statuses: {
      q1_ben_latte: 'active', // Start right away with a fun, tangible first errand!
      q2_rose_basket: 'available',
      q3_leo_glasses: 'available',
      q4_mia_bakery: 'available',
      q5_emma_grant: 'available',
      q6_gus_pier: 'available',
    },
    bag: [],
    pickedWorldItems: [],
  };
}

export function loadQuestState(): QuestProgressState {
  try {
    const raw = localStorage.getItem(QUEST_STORAGE_KEY);
    if (!raw) return createInitialQuestState();
    const parsed = JSON.parse(raw) as Partial<QuestProgressState>;
    const base = createInitialQuestState();
    return {
      statuses: { ...base.statuses, ...(parsed.statuses ?? {}) },
      bag: Array.isArray(parsed.bag) ? parsed.bag : [],
      pickedWorldItems: Array.isArray(parsed.pickedWorldItems)
        ? parsed.pickedWorldItems
        : [],
    };
  } catch {
    return createInitialQuestState();
  }
}

export function saveQuestState(state: QuestProgressState): void {
  try {
    localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function resetQuestState(): QuestProgressState {
  const fresh = createInitialQuestState();
  saveQuestState(fresh);
  return fresh;
}

export function addBagItems(
  state: QuestProgressState,
  items: BagItemId[]
): QuestProgressState {
  const merged = new Set<BagItemId>(state.bag);
  for (const id of items) merged.add(id);
  const next: QuestProgressState = { ...state, bag: Array.from(merged) };
  saveQuestState(next);
  return next;
}

export function removeBagItems(
  state: QuestProgressState,
  items: BagItemId[]
): QuestProgressState {
  const rm = new Set<BagItemId>(items);
  const next: QuestProgressState = {
    ...state,
    bag: state.bag.filter((id) => !rm.has(id)),
  };
  saveQuestState(next);
  return next;
}

export function setQuestStatus(
  state: QuestProgressState,
  questId: QuestId,
  status: QuestStatus
): QuestProgressState {
  const next: QuestProgressState = {
    ...state,
    statuses: { ...state.statuses, [questId]: status },
  };
  saveQuestState(next);
  return next;
}

export function getPrimaryActiveQuest(
  state: QuestProgressState,
  unlockedAreas: string[]
): QuestDefinition | null {
  for (const q of VILLAGE_QUESTS) {
    const st = state.statuses[q.id];
    if (st === 'completed') continue;
    if (q.id === 'q2_rose_basket' && !unlockedAreas.includes('farm')) continue;
    if ((q.id === 'q3_leo_glasses' || q.id === 'q5_emma_grant') && !unlockedAreas.includes('square'))
      continue;
    if (q.id === 'q4_mia_bakery' && !unlockedAreas.includes('square')) continue;
    if (q.id === 'q6_gus_pier' && !unlockedAreas.includes('bakery')) continue;
    return q;
  }
  return null;
}
