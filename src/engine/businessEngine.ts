// 纯确定性经营状态机 & 交易校验层
// 原则：金币、库存、农田成熟度、配方扣料、订单结算与升级解锁全部由这里确定性校验与修改，
// AI 语言层只输出语义意图，绝不直接篡改游戏资产。

export type IngredientId = 'beans' | 'milk' | 'oat_milk' | 'syrup' | 'cups';

export type CropId = 'coffee_beans' | 'oats' | 'mint';

export type DrinkId =
  | 'latte'
  | 'oat_latte'
  | 'iced_americano'
  | 'mint_mocha'
  | 'honey_latte';

export type DrinkTemp = 'hot' | 'iced';

export type SugarLevel = 'regular' | 'less_sugar';

export type PlotStage = 'empty' | 'sown' | 'watered' | 'ready';

export type EntrepreneurZone =
  | 'farm'
  | 'market'
  | 'shop'
  | 'square'
  | 'bakery'
  | 'pier';

export interface IngredientSpec {
  id: IngredientId;
  nameEn: string;
  nameZh: string;
  emoji: string;
  basePrice: number;
  unitZh: string;
}

export interface CropSpec {
  id: CropId;
  nameEn: string;
  nameZh: string;
  emoji: string;
  seedCost: number;
  growthMs: number;
  yieldIngredient: IngredientId;
  yieldAmount: number;
}

export interface DrinkRecipe {
  id: DrinkId;
  nameEn: string;
  nameZh: string;
  emoji: string;
  basePrice: number;
  defaultTemp: DrinkTemp;
  ingredients: Partial<Record<IngredientId, number>>;
  requiresUpgradeId?: string;
}

export interface ShopUpgrade {
  id: string;
  nameEn: string;
  nameZh: string;
  descZh: string;
  cost: number;
  priceBonus: number;
  emoji: string;
}

export interface FarmPlot {
  id: number;
  stage: PlotStage;
  cropId: CropId | null;
  wateredAt: number | null;
  readyAt: number | null;
}

export interface CraftedDrink {
  drinkId: DrinkId;
  temp: DrinkTemp;
  sugar: SugarLevel;
}

export interface MarketDailyEvent {
  id: string;
  titleZh: string;
  descZh: string;
  targetIngredient: IngredientId;
  priceDelta: number; // e.g., +1.5 price hike
  negotiationHookEn: string;
  negotiationHookZh: string;
}

export interface BusinessState {
  day: number;
  coins: number;
  reputation: number; // 0 - 100
  totalRevenue: number;
  totalOrdersServed: number;
  streak: number;
  inventory: Record<IngredientId, number>;
  plots: FarmPlot[];
  unlockedUpgrades: string[];
  /** 当前在市场谈下来的单次折扣（0 ~ 0.25，买完一笔后重置） */
  activeMarketDiscount: number;
  activeMarketEvent: MarketDailyEvent;
  /** 新手指引是否已完成 */
  tutorialDone?: boolean;
  /** 一步一步开拓解锁的区域（初始仅开放咖啡店 + Ben 市场，攒钱或拿钥匙解锁农场/广场/烘焙坊/湖畔码头） */
  unlockedAreas: EntrepreneurZone[];
  /** 是否解锁隐藏蜂蜜特调配方（Leo 赠送） */
  honeyRecipeUnlocked?: boolean;
  /** 是否与烘焙坊 Mia 达成可颂套餐联名（每杯售价永久 +$3.5） */
  croissantPartnerUnlocked?: boolean;
  /** 是否达成湖畔老船长传奇创始人称号 */
  villageLegendUnlocked?: boolean;
}

export interface ExpansionSpec {
  areaId: 'farm' | 'square' | 'bakery' | 'pier';
  titleEn: string;
  titleZh: string;
  descEn: string;
  descZh: string;
  cost: number;
  keyItemId?: 'farm_key' | 'bakery_key' | 'pier_key';
  emoji: string;
}

export const VILLAGE_EXPANSIONS: ExpansionSpec[] = [
  {
    areaId: 'farm',
    titleEn: 'Clear West Woods → Sunny Farm',
    titleZh: '砍树开荒 · 解锁阳光农场',
    descEn: 'Grow your own coffee beans & oats + meet Neighbor Rose!',
    descZh: '解锁 4 块自种农田 + 农场邻居 Rose（帮 Ben 送拿铁可免费拿钥匙！）',
    cost: 18,
    keyItemId: 'farm_key',
    emoji: '🌱',
  },
  {
    areaId: 'square',
    titleEn: 'Clear Center Woods → Fountain Square',
    titleZh: '开拓中心林地 · 解锁喷泉广场',
    descEn: 'Build the village plaza + meet Leo & Food Blogger Emma!',
    descZh: '建起喷泉广场 + 邻居 Leo 寒暄 & 美食家 Emma 赞助奇遇！',
    cost: 24,
    emoji: '🌳',
  },
  {
    areaId: 'bakery',
    titleEn: "Clear East Path → Mia's Bakery",
    titleZh: '开拓东边街角 · 解锁 Mia 烘焙坊',
    descEn: 'Partner with Baker Mia for Croissant Combos (+$3.5/cup)!',
    descZh: '和面包师 Mia 谈成可颂甜点联名（每杯永久 +$3.5！帮 Leo 找眼镜免费拿钥匙）',
    cost: 32,
    keyItemId: 'bakery_key',
    emoji: '🥐',
  },
  {
    areaId: 'pier',
    titleEn: 'Repair South Bridge → Lakeside Pier',
    titleZh: '修通南边栈桥 · 解锁阳光湖畔码头',
    descEn: 'Enjoy lake views, find the compass & chat travel tales with Captain Gus!',
    descZh: '解锁蓝湖木栈桥与老船长 Gus，聊环球旅行赢传奇黄金豆！',
    cost: 36,
    keyItemId: 'pier_key',
    emoji: '🌊',
  },
];

export interface ActionResult<T = undefined> {
  ok: boolean;
  errorZh?: string;
  state: BusinessState;
  data?: T;
}

export const INGREDIENTS: Record<IngredientId, IngredientSpec> = {
  beans: {
    id: 'beans',
    nameEn: 'Coffee Beans',
    nameZh: '咖啡豆',
    emoji: '🫘',
    basePrice: 3.5,
    unitZh: '份',
  },
  milk: {
    id: 'milk',
    nameEn: 'Fresh Milk',
    nameZh: '鲜奶',
    emoji: '🥛',
    basePrice: 2.5,
    unitZh: '瓶',
  },
  oat_milk: {
    id: 'oat_milk',
    nameEn: 'Oat Milk',
    nameZh: '燕麦奶',
    emoji: '🌾',
    basePrice: 3.5,
    unitZh: '盒',
  },
  syrup: {
    id: 'syrup',
    nameEn: 'Mint Syrup',
    nameZh: '薄荷糖浆',
    emoji: '🌿',
    basePrice: 2.5,
    unitZh: '瓶',
  },
  cups: {
    id: 'cups',
    nameEn: 'Paper Cups',
    nameZh: '外带杯',
    emoji: '🥤',
    basePrice: 1.0,
    unitZh: '个',
  },
};

export const CROPS: Record<CropId, CropSpec> = {
  coffee_beans: {
    id: 'coffee_beans',
    nameEn: 'Coffee Cherries',
    nameZh: '咖啡果',
    emoji: '🫘',
    seedCost: 3.0,
    growthMs: 20_000, // 20s Demo-friendly real-time growth
    yieldIngredient: 'beans',
    yieldAmount: 3,
  },
  oats: {
    id: 'oats',
    nameEn: 'Golden Oats',
    nameZh: '黄金燕麦',
    emoji: '🌾',
    seedCost: 3.0,
    growthMs: 24_000,
    yieldIngredient: 'oat_milk',
    yieldAmount: 2,
  },
  mint: {
    id: 'mint',
    nameEn: 'Sweet Mint',
    nameZh: '清甜薄荷',
    emoji: '🌿',
    seedCost: 2.0,
    growthMs: 18_000,
    yieldIngredient: 'syrup',
    yieldAmount: 2,
  },
};

export const DRINK_RECIPES: Record<DrinkId, DrinkRecipe> = {
  iced_americano: {
    id: 'iced_americano',
    nameEn: 'Iced Americano',
    nameZh: '冰美式',
    emoji: '🧊',
    basePrice: 5.5,
    defaultTemp: 'iced',
    ingredients: { beans: 1, cups: 1 },
  },
  latte: {
    id: 'latte',
    nameEn: 'Classic Latte',
    nameZh: '经典拿铁',
    emoji: '☕',
    basePrice: 7.0,
    defaultTemp: 'hot',
    ingredients: { beans: 1, milk: 1, cups: 1 },
  },
  oat_latte: {
    id: 'oat_latte',
    nameEn: 'Oat Milk Latte',
    nameZh: '燕麦拿铁',
    emoji: '🌾',
    basePrice: 8.5,
    defaultTemp: 'hot',
    ingredients: { beans: 1, oat_milk: 1, cups: 1 },
  },
  mint_mocha: {
    id: 'mint_mocha',
    nameEn: 'Mint Latte',
    nameZh: '薄荷特调',
    emoji: '🌿',
    basePrice: 9.0,
    defaultTemp: 'iced',
    ingredients: { beans: 1, milk: 1, syrup: 1, cups: 1 },
  },
  honey_latte: {
    id: 'honey_latte',
    nameEn: 'Honey Latte',
    nameZh: '秘方蜂蜜拿铁',
    emoji: '🍯',
    basePrice: 12.0,
    defaultTemp: 'hot',
    ingredients: { beans: 1, milk: 1, cups: 1 },
  },
};

export const SHOP_UPGRADES: ShopUpgrade[] = [
  {
    id: 'pro_grinder',
    nameEn: 'Pro Espresso Grinder',
    nameZh: '精品意式磨豆机',
    descZh: '每杯饮品售价 +$1.0，口碑涨得更快',
    cost: 28,
    priceBonus: 1.0,
    emoji: '⚙️',
  },
  {
    id: 'cozy_patio',
    nameEn: 'Sunny Patio Seats',
    nameZh: '露天阳光雅座',
    descZh: '每杯饮品售价 +$1.5，小费更慷慨',
    cost: 48,
    priceBonus: 1.5,
    emoji: '🪴',
  },
  {
    id: 'roastery_sign',
    nameEn: 'Artisan Neon Sign',
    nameZh: '精品烘焙招牌',
    descZh: '每杯饮品售价 +$2.0，解锁黄金招牌店',
    cost: 75,
    priceBonus: 2.0,
    emoji: '✨',
  },
];

export const MARKET_EVENTS: MarketDailyEvent[] = [
  {
    id: 'beans_hike',
    titleZh: '咖啡豆今日涨价',
    descZh: '港口延迟导致咖啡豆涨了 $1.5，开口和 Ben 砍价最多能打 75 折！',
    targetIngredient: 'beans',
    priceDelta: 1.5,
    negotiationHookEn:
      'Beans went up today — $5 a pack! Rough week for shipping, boss.',
    negotiationHookZh: '老板，今天咖啡豆涨到 5 块一包了！这周物流太紧张了。',
  },
  {
    id: 'oat_shortage',
    titleZh: '燕麦奶紧俏',
    descZh: '附近咖啡店都在抢燕麦奶，单价涨了 $1.0，试试问新鲜度并谈个老客价。',
    targetIngredient: 'oat_milk',
    priceDelta: 1.0,
    negotiationHookEn:
      'Oat milk is super tight today — $4.50 each. Want me to hold a couple for you?',
    negotiationHookZh: '今天燕麦奶特别抢手，4.5 刀一盒，要我给你留几盒吗？',
  },
  {
    id: 'fresh_milk_promo',
    titleZh: '鲜奶刚到货',
    descZh: '牧场直送鲜奶刚到，和 Ben 聊聊批量进货能拿到很划算的折扣。',
    targetIngredient: 'milk',
    priceDelta: 0.5,
    negotiationHookEn:
      'Just unloaded fresh morning milk! Buying in bulk today, boss?',
    negotiationHookZh: '早上刚卸货的新鲜牛奶！老板今天打算多囤一点吗？',
  },
];

const STORAGE_KEY = 'lingo_entrepreneur_business_v2';

export function roundMoney(v: number): number {
  return Math.round(v * 100) / 100;
}

export function createInitialBusinessState(): BusinessState {
  return {
    day: 1,
    coins: 24.0,
    reputation: 50,
    totalRevenue: 0,
    totalOrdersServed: 0,
    streak: 0,
    inventory: {
      beans: 3,
      milk: 2,
      oat_milk: 0, // 刻意初始为 0：让玩家体验「问 Mochi 怎么推荐替代品」或「去 Ben 市场开口进货」
      syrup: 1,
      cups: 4,
    },
    plots: [
      { id: 0, stage: 'ready', cropId: 'coffee_beans', wateredAt: Date.now() - 25_000, readyAt: Date.now() - 1000 },
      { id: 1, stage: 'ready', cropId: 'oats', wateredAt: Date.now() - 26_000, readyAt: Date.now() - 1000 },
      { id: 2, stage: 'watered', cropId: 'mint', wateredAt: Date.now() - 5_000, readyAt: Date.now() + 14_000 },
      { id: 3, stage: 'empty', cropId: null, wateredAt: null, readyAt: null },
    ],
    unlockedUpgrades: [],
    activeMarketDiscount: 0,
    activeMarketEvent: MARKET_EVENTS[0],
    // 开局开放核心 4 区（咖啡馆 + 集市 + 中心喷泉广场 + 阳光农场），烘焙坊与湖畔码头软锁可见！
    unlockedAreas: ['shop', 'market', 'square', 'farm'],
  };
}

/** 🎬 录屏/展厅全开模式：一键点亮全镇 6 大区域 + 满级装饰 + 黄金作物，专为拍视频空镜准备 */
export function createShowcaseBusinessState(): BusinessState {
  const now = Date.now();
  return {
    day: 3,
    coins: 88.5,
    reputation: 92,
    totalRevenue: 146.0,
    totalOrdersServed: 12,
    streak: 5,
    inventory: {
      beans: 6,
      milk: 5,
      oat_milk: 5,
      syrup: 4,
      cups: 9,
    },
    plots: [
      { id: 0, stage: 'ready', cropId: 'coffee_beans', wateredAt: now - 30_000, readyAt: now - 1000 },
      { id: 1, stage: 'ready', cropId: 'oats', wateredAt: now - 30_000, readyAt: now - 1000 },
      { id: 2, stage: 'ready', cropId: 'mint', wateredAt: now - 30_000, readyAt: now - 1000 },
      { id: 3, stage: 'ready', cropId: 'coffee_beans', wateredAt: now - 30_000, readyAt: now - 1000 },
    ],
    unlockedUpgrades: ['pro_grinder', 'cozy_patio', 'roastery_sign'],
    activeMarketDiscount: 0.15,
    activeMarketEvent: MARKET_EVENTS[0],
    tutorialDone: true,
    unlockedAreas: ['shop', 'market', 'square', 'farm', 'bakery', 'pier'],
    honeyRecipeUnlocked: true,
    croissantPartnerUnlocked: true,
  };
}

export function loadBusinessState(): BusinessState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialBusinessState();
    const parsed = JSON.parse(raw) as Partial<BusinessState>;
    const fallback = createInitialBusinessState();
    const mergedAreas = Array.from(
      new Set<EntrepreneurZone>([
        'shop',
        'market',
        'square',
        'farm',
        ...(Array.isArray(parsed.unlockedAreas) ? parsed.unlockedAreas : []),
      ])
    );
    return {
      ...fallback,
      ...parsed,
      inventory: { ...fallback.inventory, ...(parsed.inventory ?? {}) },
      plots:
        Array.isArray(parsed.plots) && parsed.plots.length === 4
          ? parsed.plots
          : fallback.plots,
      unlockedUpgrades: Array.isArray(parsed.unlockedUpgrades)
        ? parsed.unlockedUpgrades
        : [],
      unlockedAreas: mergedAreas,
      activeMarketEvent: parsed.activeMarketEvent ?? fallback.activeMarketEvent,
    };
  } catch {
    return createInitialBusinessState();
  }
}

export function saveBusinessState(state: BusinessState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetBusinessState(): BusinessState {
  const fresh = createInitialBusinessState();
  saveBusinessState(fresh);
  return fresh;
}

/** 计算当前某个原料的确定性市场单价（含当日涨跌 + 谈判折扣） */
export function getMarketUnitPrice(
  state: BusinessState,
  ingredientId: IngredientId
): { listPrice: number; finalPrice: number } {
  const base = INGREDIENTS[ingredientId].basePrice;
  const delta =
    state.activeMarketEvent.targetIngredient === ingredientId
      ? state.activeMarketEvent.priceDelta
      : 0;
  const listPrice = roundMoney(Math.max(0.5, base + delta));
  const clampedDiscount = Math.min(0.25, Math.max(0, state.activeMarketDiscount));
  const finalPrice = roundMoney(Math.max(0.5, listPrice * (1 - clampedDiscount)));
  return { listPrice, finalPrice };
}

/** 计算某饮品的确定性售价（含已解锁设备加成 + 烘焙坊可颂联名加成） */
export function getDrinkSellingPrice(
  state: BusinessState,
  drinkId: DrinkId
): number {
  const recipe = DRINK_RECIPES[drinkId];
  const bonus = SHOP_UPGRADES.filter((u) =>
    state.unlockedUpgrades.includes(u.id)
  ).reduce((sum, u) => sum + u.priceBonus, 0);
  const comboBonus = state.croissantPartnerUnlocked ? 3.5 : 0;
  return roundMoney(recipe.basePrice + bonus + comboBonus);
}

/** 检查当前库存是否足够制作某款饮品 */
export function checkRecipeStock(
  state: BusinessState,
  drinkId: DrinkId
): { canCraft: boolean; missing: IngredientId[] } {
  const recipe = DRINK_RECIPES[drinkId];
  const missing: IngredientId[] = [];
  for (const [key, need] of Object.entries(recipe.ingredients)) {
    const id = key as IngredientId;
    if ((state.inventory[id] ?? 0) < (need ?? 0)) {
      missing.push(id);
    }
  }
  return { canCraft: missing.length === 0, missing };
}

/** 1. 农田播种（确定性扣种子费） */
export function sowPlot(
  state: BusinessState,
  plotId: number,
  cropId: CropId
): ActionResult {
  const plot = state.plots.find((p) => p.id === plotId);
  if (!plot) return { ok: false, errorZh: '地块不存在', state };
  if (plot.stage !== 'empty') {
    return { ok: false, errorZh: '这块地已经有作物了', state };
  }
  const crop = CROPS[cropId];
  if (state.coins < crop.seedCost) {
    return {
      ok: false,
      errorZh: `金币不足，购买 ${crop.nameZh} 种子需要 $${crop.seedCost.toFixed(1)}`,
      state,
    };
  }
  const next: BusinessState = {
    ...state,
    coins: roundMoney(state.coins - crop.seedCost),
    plots: state.plots.map((p) =>
      p.id === plotId
        ? { ...p, stage: 'sown', cropId, wateredAt: null, readyAt: null }
        : p
    ),
  };
  return { ok: true, state: next };
}

/** 2. 农田浇水（确定性启动生长倒计时） */
export function waterPlot(
  state: BusinessState,
  plotId: number,
  now = Date.now()
): ActionResult {
  const plot = state.plots.find((p) => p.id === plotId);
  if (!plot || plot.stage !== 'sown' || !plot.cropId) {
    return { ok: false, errorZh: '请先播种再浇水', state };
  }
  const crop = CROPS[plot.cropId];
  const next: BusinessState = {
    ...state,
    plots: state.plots.map((p) =>
      p.id === plotId
        ? { ...p, stage: 'watered', wateredAt: now, readyAt: now + crop.growthMs }
        : p
    ),
  };
  return { ok: true, state: next };
}

/** 3. 农田实时时钟更新 */
export function tickFarmPlots(
  state: BusinessState,
  now = Date.now()
): { changed: boolean; state: BusinessState } {
  let changed = false;
  const plots = state.plots.map((p) => {
    if (p.stage === 'watered' && p.readyAt !== null && now >= p.readyAt) {
      changed = true;
      return { ...p, stage: 'ready' as PlotStage };
    }
    return p;
  });
  if (!changed) return { changed: false, state };
  return { changed: true, state: { ...state, plots } };
}

/** 4. 农田收获（确定性入库） */
export function harvestPlot(
  state: BusinessState,
  plotId: number
): ActionResult<{ ingredientId: IngredientId; amount: number; cropNameZh: string }> {
  const plot = state.plots.find((p) => p.id === plotId);
  if (!plot || plot.stage !== 'ready' || !plot.cropId) {
    return { ok: false, errorZh: '作物还没有成熟哦', state };
  }
  const crop = CROPS[plot.cropId];
  const next: BusinessState = {
    ...state,
    inventory: {
      ...state.inventory,
      [crop.yieldIngredient]:
        (state.inventory[crop.yieldIngredient] ?? 0) + crop.yieldAmount,
    },
    plots: state.plots.map((p) =>
      p.id === plotId
        ? { ...p, stage: 'empty', cropId: null, wateredAt: null, readyAt: null }
        : p
    ),
  };
  return {
    ok: true,
    state: next,
    data: {
      ingredientId: crop.yieldIngredient,
      amount: crop.yieldAmount,
      cropNameZh: crop.nameZh,
    },
  };
}

/** 5. 应用经 AI 谈判后的折扣（确定性限幅，绝不允许越权） */
export function applyNegotiatedDiscount(
  state: BusinessState,
  outcome: 'none' | 'small_discount' | 'great_discount'
): ActionResult<{ discountPct: number }> {
  const map = {
    none: 0,
    small_discount: 0.15,
    great_discount: 0.25,
  };
  const target = Math.max(state.activeMarketDiscount, map[outcome] ?? 0);
  const clamped = Math.min(0.25, Math.max(0, target));
  return {
    ok: true,
    state: { ...state, activeMarketDiscount: clamped },
    data: { discountPct: Math.round(clamped * 100) },
  };
}

/** 6. 市场采购原料（确定性扣款 + 入库） */
export function buyIngredient(
  state: BusinessState,
  ingredientId: IngredientId,
  quantity: number
): ActionResult<{ totalCost: number; saved: number }> {
  const safeQty = Math.max(1, Math.min(10, Math.floor(quantity)));
  const { listPrice, finalPrice } = getMarketUnitPrice(state, ingredientId);
  const totalCost = roundMoney(finalPrice * safeQty);
  const saved = roundMoney((listPrice - finalPrice) * safeQty);

  if (state.coins < totalCost) {
    return {
      ok: false,
      errorZh: `余额不足！需要 $${totalCost.toFixed(1)}，当前只有 $${state.coins.toFixed(1)}`,
      state,
    };
  }

  const next: BusinessState = {
    ...state,
    coins: roundMoney(state.coins - totalCost),
    inventory: {
      ...state.inventory,
      [ingredientId]: (state.inventory[ingredientId] ?? 0) + safeQty,
    },
    // 用完折扣后恢复正常价格，鼓励下次进货再谈判
    activeMarketDiscount: 0,
  };

  return { ok: true, state: next, data: { totalCost, saved } };
}

/** 7. 购买店铺升级（确定性校验） */
export function buyShopUpgrade(
  state: BusinessState,
  upgradeId: string
): ActionResult<{ upgrade: ShopUpgrade }> {
  const upg = SHOP_UPGRADES.find((u) => u.id === upgradeId);
  if (!upg) return { ok: false, errorZh: '未找到该升级项', state };
  if (state.unlockedUpgrades.includes(upgradeId)) {
    return { ok: false, errorZh: '已经解锁过这个设备啦', state };
  }
  if (state.coins < upg.cost) {
    return {
      ok: false,
      errorZh: `还需要 $${roundMoney(upg.cost - state.coins).toFixed(1)} 才能购买 ${upg.nameZh}`,
      state,
    };
  }
  const next: BusinessState = {
    ...state,
    coins: roundMoney(state.coins - upg.cost),
    reputation: Math.min(100, state.reputation + 6),
    unlockedUpgrades: [...state.unlockedUpgrades, upgradeId],
  };
  return { ok: true, state: next, data: { upgrade: upg } };
}

/** 8. 咖啡店出杯结算（确定性扣库存 + 核对订单 + 发钱与口碑） */
export function serveCraftedDrink(
  state: BusinessState,
  crafted: CraftedDrink,
  expected: CraftedDrink,
  customerMoodBonus = 0
): ActionResult<{
  matchQuality: 'perfect' | 'partial' | 'wrong';
  earnedCoins: number;
  tipCoins: number;
  repDelta: number;
  summaryZh: string;
}> {
  const stockCheck = checkRecipeStock(state, crafted.drinkId);
  if (!stockCheck.canCraft) {
    const names = stockCheck.missing.map((m) => INGREDIENTS[m].nameZh).join('、');
    return {
      ok: false,
      errorZh: `缺少原料：${names}！请去农场收获或原料市场采购`,
      state,
    };
  }

  // 确定性扣除原料
  const recipe = DRINK_RECIPES[crafted.drinkId];
  const nextInventory = { ...state.inventory };
  for (const [k, need] of Object.entries(recipe.ingredients)) {
    const id = k as IngredientId;
    nextInventory[id] = Math.max(0, (nextInventory[id] ?? 0) - (need ?? 0));
  }

  const sellPrice = getDrinkSellingPrice(state, crafted.drinkId);
  const sameDrink = crafted.drinkId === expected.drinkId;
  const sameTemp = crafted.temp === expected.temp;
  const sameSugar = crafted.sugar === expected.sugar;

  let matchQuality: 'perfect' | 'partial' | 'wrong' = 'wrong';
  let earnedCoins = 0;
  let tipCoins = 0;
  let repDelta = 0;
  let summaryZh = '';

  if (sameDrink && sameTemp && sameSugar) {
    matchQuality = 'perfect';
    tipCoins = roundMoney(1.5 + Math.max(0, customerMoodBonus) * 0.5);
    earnedCoins = roundMoney(sellPrice + tipCoins);
    repDelta = 5;
    summaryZh = `完美出杯！售价 $${sellPrice.toFixed(1)} + 小费 $${tipCoins.toFixed(1)}`;
  } else if (sameDrink) {
    matchQuality = 'partial';
    tipCoins = 0;
    earnedCoins = sellPrice;
    repDelta = 1;
    const diffHints: string[] = [];
    if (!sameTemp) {
      diffHints.push(expected.temp === 'iced' ? '顾客要冰的(Iced)' : '顾客要热的(Hot)');
    }
    if (!sameSugar) {
      diffHints.push(
        expected.sugar === 'less_sugar' ? '顾客要少糖(Less Sugar)' : '顾客要正常糖'
      );
    }
    summaryZh = `饮品对了，但细节有偏差（${diffHints.join('、')}），收到基础杯价 $${sellPrice.toFixed(1)}`;
  } else {
    matchQuality = 'wrong';
    earnedCoins = 0;
    tipCoins = 0;
    repDelta = -4;
    summaryZh = `做错品类啦！顾客要的是 ${DRINK_RECIPES[expected.drinkId].nameZh}，已消耗原料且未收款`;
  }

  const nextOrders =
    matchQuality === 'wrong' ? state.totalOrdersServed : state.totalOrdersServed + 1;
  // 每完成 3 单进入下一营业日并轮换一条市场动态事件
  const nextDay = Math.floor(nextOrders / 3) + 1;
  const nextMarketEvent =
    nextDay !== state.day
      ? MARKET_EVENTS[(nextDay - 1) % MARKET_EVENTS.length]
      : state.activeMarketEvent;

  const next: BusinessState = {
    ...state,
    day: nextDay,
    coins: roundMoney(state.coins + earnedCoins),
    reputation: Math.max(0, Math.min(100, state.reputation + repDelta)),
    totalRevenue: roundMoney(state.totalRevenue + earnedCoins),
    totalOrdersServed: nextOrders,
    streak: matchQuality === 'perfect' ? state.streak + 1 : 0,
    inventory: nextInventory,
    activeMarketEvent: nextMarketEvent,
  };

  return {
    ok: true,
    state: next,
    data: { matchQuality, earnedCoins, tipCoins, repDelta, summaryZh },
  };
}

/** 9. 农场邻居聊天奖励：确定性加速所有生长中作物（提前 12 秒）或赠送 1 份咖啡豆 */
export function applyFarmChatPerk(
  state: BusinessState,
  now = Date.now()
): ActionResult<{ perkDescEn: string; perkDescZh: string }> {
  const hasWatered = state.plots.some((p) => p.stage === 'watered' && p.readyAt);
  if (hasWatered) {
    const plots = state.plots.map((p) => {
      if (p.stage !== 'watered' || !p.readyAt) return p;
      const newReadyAt = p.readyAt - 12_000;
      return {
        ...p,
        readyAt: newReadyAt,
        stage: now >= newReadyAt ? ('ready' as PlotStage) : ('watered' as PlotStage),
      };
    });
    return {
      ok: true,
      state: { ...state, plots, reputation: Math.min(100, state.reputation + 2) },
      data: {
        perkDescEn: 'Rose helped water your crops! (-12s growth)',
        perkDescZh: 'Rose 顺手帮你松了土，作物成熟提前 12 秒！',
      },
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      inventory: {
        ...state.inventory,
        beans: (state.inventory.beans ?? 0) + 1,
      },
      reputation: Math.min(100, state.reputation + 2),
    },
    data: {
      perkDescEn: 'Rose gifted you +1 Coffee Beans & +2 Rep!',
      perkDescZh: 'Rose 送了你 1 份新鲜咖啡豆，口碑 +2！',
    },
  };
}

/** 10. 街区寒暄奖励：确定性增加口碑 + 口碑引流小费 */
export function applySmallTalkPerk(
  state: BusinessState
): ActionResult<{ coinsBonus: number; repBonus: number }> {
  const coinsBonus = 3.0;
  const repBonus = 4;
  return {
    ok: true,
    state: {
      ...state,
      coins: roundMoney(state.coins + coinsBonus),
      reputation: Math.min(100, state.reputation + repBonus),
    },
    data: { coinsBonus, repBonus },
  };
}

/** 11. 完成新手指引领取开业奖金 */
export function claimTutorialReward(state: BusinessState): BusinessState {
  if (state.tutorialDone) return state;
  return {
    ...state,
    coins: roundMoney(state.coins + 5.0),
    tutorialDone: true,
  };
}

/** 12. 独立地道英文表达小费暴击（确定性奖励 +$1.5，将语言能力直接绑定经营收益） */
export function awardNaturalEnglishTip(
  state: BusinessState
): ActionResult<{ tipAmount: number }> {
  const tipAmount = 1.5;
  return {
    ok: true,
    state: {
      ...state,
      coins: roundMoney(state.coins + tipAmount),
      totalRevenue: roundMoney(state.totalRevenue + tipAmount),
      reputation: Math.min(100, state.reputation + 1),
    },
    data: { tipAmount },
  };
}

/** 13. 一步一步砍树开拓新区域（支持花金币 或 用对应任务钥匙免费解锁！） */
export function unlockVillageArea(
  state: BusinessState,
  areaId: 'farm' | 'square' | 'bakery' | 'pier',
  useKeyFree = false
): ActionResult<{ spec: ExpansionSpec; paidCost: number }> {
  const spec = VILLAGE_EXPANSIONS.find((e) => e.areaId === areaId);
  if (!spec) return { ok: false, errorZh: '区域不存在', state };
  if (state.unlockedAreas.includes(areaId)) {
    return { ok: false, errorZh: '这片区域已经开拓过啦', state };
  }
  const actualCost = useKeyFree ? 0 : spec.cost;
  if (state.coins < actualCost) {
    return {
      ok: false,
      errorZh: `还需要 $${roundMoney(actualCost - state.coins).toFixed(1)} 才能开拓（当前 $${state.coins.toFixed(1)}）`,
      state,
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      coins: roundMoney(state.coins - actualCost),
      reputation: Math.min(100, state.reputation + 5),
      unlockedAreas: [...state.unlockedAreas, areaId],
    },
    data: { spec, paidCost: actualCost },
  };
}

/** 15. 确定性发放任务/跑腿/奇遇奖励（金币 + 口碑 + 可选原料/永久解锁） */
export function grantQuestReward(
  state: BusinessState,
  reward: {
    coins?: number;
    reputation?: number;
    beansBonus?: number;
    unlockHoneyRecipe?: boolean;
    unlockCroissantPartner?: boolean;
    unlockVillageLegend?: boolean;
  }
): BusinessState {
  const addCoins = roundMoney(reward.coins ?? 0);
  return {
    ...state,
    coins: roundMoney(state.coins + addCoins),
    totalRevenue: roundMoney(state.totalRevenue + addCoins),
    reputation: Math.min(100, state.reputation + (reward.reputation ?? 0)),
    inventory: {
      ...state.inventory,
      beans: (state.inventory.beans ?? 0) + (reward.beansBonus ?? 0),
    },
    honeyRecipeUnlocked: state.honeyRecipeUnlocked || Boolean(reward.unlockHoneyRecipe),
    croissantPartnerUnlocked:
      state.croissantPartnerUnlocked || Boolean(reward.unlockCroissantPartner),
    villageLegendUnlocked:
      state.villageLegendUnlocked || Boolean(reward.unlockVillageLegend),
  };
}

/** 16. 打包一杯热拿铁作为跑腿任务交付品（确定性扣 1 豆 + 1 奶 + 1 杯） */
export function packDeliveryLatte(state: BusinessState): ActionResult {
  const check = checkRecipeStock(state, 'latte');
  if (!check.canCraft) {
    const names = check.missing.map((m) => INGREDIENTS[m].nameZh).join('、');
    return { ok: false, errorZh: `缺少原料：${names}，请先补货再打包热拿铁`, state };
  }
  return {
    ok: true,
    state: {
      ...state,
      inventory: {
        ...state.inventory,
        beans: state.inventory.beans - 1,
        milk: state.inventory.milk - 1,
        cups: state.inventory.cups - 1,
      },
    },
  };
}

export interface CartItem {
  ingredientId: IngredientId;
  quantity: number;
}

/** 6B. 市场多品购物车采购（确定性逐项校验余额 + 入库 + 重置单次折扣） */
export function buyIngredientCart(
  state: BusinessState,
  items: CartItem[]
): ActionResult<{ totalCost: number; listTotal: number; saved: number }> {
  const validItems = items
    .map((it) => ({
      ingredientId: it.ingredientId,
      quantity: Math.max(1, Math.min(5, Math.floor(it.quantity || 1))),
    }))
    .filter((it) => Boolean(INGREDIENTS[it.ingredientId]));

  if (validItems.length === 0) {
    return { ok: false, errorZh: '购物车为空', state };
  }

  let totalCost = 0;
  let listTotal = 0;
  const nextInventory = { ...state.inventory };

  for (const it of validItems) {
    const { listPrice, finalPrice } = getMarketUnitPrice(state, it.ingredientId);
    listTotal += listPrice * it.quantity;
    totalCost += finalPrice * it.quantity;
    nextInventory[it.ingredientId] = (nextInventory[it.ingredientId] ?? 0) + it.quantity;
  }

  totalCost = roundMoney(totalCost);
  listTotal = roundMoney(listTotal);
  const saved = roundMoney(Math.max(0, listTotal - totalCost));

  if (state.coins < totalCost) {
    return {
      ok: false,
      errorZh: `金币不足！需要 $${totalCost.toFixed(1)}，当前只有 $${state.coins.toFixed(1)}`,
      state,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      coins: roundMoney(state.coins - totalCost),
      inventory: nextInventory,
      activeMarketDiscount: 0,
    },
    data: { totalCost, listTotal, saved },
  };
}

/** 14. Mochi 互动复盘跟读盖章奖励（确定性 +$2.0 与 +2 口碑） */
export function awardDebriefBonus(
  state: BusinessState
): ActionResult<{ bonusCoins: number }> {
  const bonusCoins = 2.0;
  return {
    ok: true,
    state: {
      ...state,
      coins: roundMoney(state.coins + bonusCoins),
      totalRevenue: roundMoney(state.totalRevenue + bonusCoins),
      reputation: Math.min(100, state.reputation + 2),
    },
    data: { bonusCoins },
  };
}
