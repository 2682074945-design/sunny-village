import {
  CampaignId,
  InventoryItem,
  LearningStage,
  MasteredSkillRecord,
  PlayerProgressState,
  TownMemoryFact,
  TownMemoryState,
} from '../types';

const MEMORY_STORAGE_KEY = 'lingo_town_memory_v3';
const PROGRESS_STORAGE_KEY = 'lingo_town_progress_v4';

export interface LevelInfo {
  level: number;
  titleZh: string;
  titleEn: string;
  currentLevelXp: number;
  nextLevelXp: number;
  percent: number;
}

const LEVEL_TIERS = [
  { level: 1, minXp: 0, titleZh: '初来乍到', titleEn: 'Newcomer' },
  { level: 2, minXp: 120, titleZh: '街区熟客', titleEn: 'Local Regular' },
  { level: 3, minXp: 280, titleZh: '开口达人', titleEn: 'Smooth Talker' },
  { level: 4, minXp: 500, titleZh: '小镇外交官', titleEn: 'Town Diplomat' },
  { level: 5, minXp: 800, titleZh: '英语小镇 VIP', titleEn: 'Lingo Legend' },
];

export function computeLevelInfo(xp: number): LevelInfo {
  let tierIdx = 0;
  for (let i = 0; i < LEVEL_TIERS.length; i++) {
    if (xp >= LEVEL_TIERS[i].minXp) tierIdx = i;
  }
  const cur = LEVEL_TIERS[tierIdx];
  const next = LEVEL_TIERS[tierIdx + 1];
  if (!next) {
    return {
      level: cur.level,
      titleZh: cur.titleZh,
      titleEn: cur.titleEn,
      currentLevelXp: xp - cur.minXp,
      nextLevelXp: 300,
      percent: 100,
    };
  }
  const span = next.minXp - cur.minXp;
  const gained = xp - cur.minXp;
  return {
    level: cur.level,
    titleZh: cur.titleZh,
    titleEn: cur.titleEn,
    currentLevelXp: gained,
    nextLevelXp: span,
    percent: Math.min(100, Math.round((gained / span) * 100)),
  };
}

export function loadPlayerProgress(): PlayerProgressState {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return { xp: 0, inventory: [], stageMastery: {} };
    const parsed = JSON.parse(raw) as Partial<PlayerProgressState>;
    return {
      xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
      stageMastery: parsed.stageMastery ?? {},
    };
  } catch {
    return { xp: 0, inventory: [], stageMastery: {} };
  }
}

export function recordScenarioStageMastery(
  prev: PlayerProgressState,
  scenarioId: string,
  stage: LearningStage
): PlayerProgressState {
  const existing = prev.stageMastery?.[scenarioId] ?? 0;
  if (existing >= stage) return prev;
  const next: PlayerProgressState = {
    ...prev,
    stageMastery: {
      ...(prev.stageMastery ?? {}),
      [scenarioId]: stage,
    },
  };
  savePlayerProgress(next);
  return next;
}

export function savePlayerProgress(state: PlayerProgressState): void {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export function addInventoryItem(
  prev: PlayerProgressState,
  item: Omit<InventoryItem, 'id' | 'acquiredAt'>
): PlayerProgressState {
  const next: PlayerProgressState = {
    ...prev,
    inventory: [
      {
        ...item,
        id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        acquiredAt: Date.now(),
      },
      ...prev.inventory,
    ].slice(0, 40),
  };
  savePlayerProgress(next);
  return next;
}

const EMPTY_MEMORY: TownMemoryState = {
  facts: [],
  masteredSkills: [],
};

export function loadTownMemory(): TownMemoryState {
  try {
    const raw = localStorage.getItem(MEMORY_STORAGE_KEY);
    if (!raw) return EMPTY_MEMORY;
    const parsed = JSON.parse(raw) as Partial<TownMemoryState>;
    return {
      facts: Array.isArray(parsed.facts) ? parsed.facts : [],
      masteredSkills: Array.isArray(parsed.masteredSkills)
        ? parsed.masteredSkills
        : [],
    };
  } catch {
    return EMPTY_MEMORY;
  }
}

export function saveTownMemory(state: TownMemoryState): void {
  try {
    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function addTownMemoryFacts(
  prev: TownMemoryState,
  newTexts: string[],
  sourceShopZh: string,
  campaignId?: CampaignId
): TownMemoryState {
  const existingNorm = new Set(prev.facts.map((f) => f.text.trim().toLowerCase()));
  const added: TownMemoryFact[] = [];
  for (const raw of newTexts) {
    const text = raw.trim();
    if (!text || existingNorm.has(text.toLowerCase())) continue;
    existingNorm.add(text.toLowerCase());
    added.push({
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      sourceShopZh,
      campaignId,
      createdAt: Date.now(),
    });
  }
  const next: TownMemoryState = {
    ...prev,
    facts: [...added, ...prev.facts].slice(0, 20),
  };
  saveTownMemory(next);
  return next;
}

export function removeTownMemoryFact(
  prev: TownMemoryState,
  id: string
): TownMemoryState {
  const next: TownMemoryState = {
    ...prev,
    facts: prev.facts.filter((f) => f.id !== id),
  };
  saveTownMemory(next);
  return next;
}

export function addMasteredSkills(
  prev: TownMemoryState,
  skills: MasteredSkillRecord[]
): TownMemoryState {
  const seen = new Set(prev.masteredSkills.map((s) => s.phrase.toLowerCase()));
  const added: MasteredSkillRecord[] = [];
  for (const s of skills) {
    if (!seen.has(s.phrase.toLowerCase())) {
      seen.add(s.phrase.toLowerCase());
      added.push(s);
    }
  }
  if (added.length === 0) return prev;
  const next: TownMemoryState = {
    ...prev,
    masteredSkills: [...added, ...prev.masteredSkills].slice(0, 60),
  };
  saveTownMemory(next);
  return next;
}
