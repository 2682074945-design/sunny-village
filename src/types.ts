export type ProviderPresetId =
  | 'deepseek'
  | 'siliconflow'
  | 'qwen'
  | 'doubao'
  | 'openai'
  | 'custom';

export type DifficultyLevel = 'lv1' | 'lv2' | 'lv3';

export type LearningStage = 1 | 2 | 3; // 1=剧本跟演, 2=挖空复述, 3=脱稿实战

export interface ApiConfig {
  preset: ProviderPresetId;
  baseUrl: string;
  apiKey: string;
  model: string;
  speechRate: number;
  autoSpeak: boolean;
  difficulty: DifficultyLevel;
  learningStage: LearningStage;
  handsFreeVoice: boolean;
  delayedSubtitles: boolean;
}

export interface MenuItem {
  name: string;
  price: number;
  zh: string;
}

export interface TargetSkillCard {
  id: string;
  phrase: string;
  zh: string;
  tip: string;
  matchPatterns: string[];
}

export interface MissionBrief {
  senderName: string;
  senderTag: string;
  storyZh: string;
  checklistZh: string[];
}

export type CampaignId = 'town' | 'pm_office';

export type CampaignTheme = 'outdoor_town' | 'tech_office';

export interface CampaignConfig {
  id: CampaignId;
  nameZh: string;
  nameEn: string;
  badge: string;
  subtitleZh: string;
  theme: CampaignTheme;
  scenarios: NpcScenario[];
}

export type PropVisualType =
  | 'cup'
  | 'iced_cup'
  | 'oat_milk'
  | 'croissant'
  | 'cinnamon_roll'
  | 'bread_loaf'
  | 'lozenge_box'
  | 'pill_bottle'
  | 'vit_c'
  | 'laptop'
  | 'prd_doc'
  | 'chart_tablet'
  | 'sticky_notes'
  | 'offer_folder';

export interface CounterProp {
  id: string;
  scenarioId: string;
  nameEn: string;
  nameZh: string;
  price?: number;
  sampleAskEn: string;
  visualType: PropVisualType;
  offsetZ: number;
}

export interface QuestStep {
  id: string;
  titleZh: string;
  goalZh: string;
  goalEn: string;
  keywords: string[];
  sampleSentences: string[];
  /** Stage 1 剧本跟演：唯一清晰的一句标准短句 */
  scriptEn?: string;
  scriptZh?: string;
  /** Stage 2 挖空复述：用 [word] 标出要挖空记忆的 1-2 个核心词 */
  clozeTemplate?: string;
  clozeHintZh?: string;
}

export interface NpcScenario {
  id: string;
  campaignId?: CampaignId;
  orderIndex: number;
  isCustom?: boolean;
  actionMode?: 'pay' | 'signoff';
  actionLabelZh?: string;
  actionLabelEn?: string;
  lootNameEn?: string;
  lootNameZh?: string;
  nextScenarioId?: string;
  nextHintZh?: string;
  shopName: string;
  shopNameZh: string;
  npcName: string;
  roleTitle: string;
  roleTitleZh: string;
  themeColor: string;
  accentHex: number;
  position: { x: number; z: number };
  teleportPos: { x: number; z: number; yaw: number };
  goalZh: string;
  brief: MissionBrief;
  targetSkills: TargetSkillCard[];
  counterProps: CounterProp[];
  menu: MenuItem[];
  steps: QuestStep[];
  openingEn: string;
  openingZh: string;
  openingEnSimple?: string;
  openingZhSimple?: string;
  npcPersonaPrompt: string;
}

export type NpcActionType =
  | 'idle'
  | 'wave'
  | 'hold_item'
  | 'warm_oven'
  | 'hand_over'
  | 'jump_happy'
  | 'think';

export type NpcMoodType =
  | 'neutral'
  | 'happy'
  | 'love'
  | 'thinking'
  | 'impressed';

export interface AiTurnResponse {
  reply_en: string;
  reply_zh: string;
  step_passed: boolean;
  ready_to_pay: boolean;
  keywords: string[];
  hints: string[];
  used_skill_ids?: string[];
  item_ordered?: string;
  price?: number;
  npc_action?: NpcActionType;
  show_prop?: PropVisualType | 'none';
  npc_mood?: NpcMoodType;
}

export interface ChineseHelpResponse {
  survival_en: string;
  survival_note: string;
  native_en: string;
  native_note: string;
}

export interface DebriefUpgradeItem {
  you_said: string;
  native_says: string;
  why_zh: string;
}

export interface DebriefPhrase {
  en: string;
  zh: string;
}

export interface DebriefReport {
  stars: number;
  summary_zh: string;
  word_count: number;
  turns_count: number;
  upgrades: DebriefUpgradeItem[];
  takeaways: DebriefPhrase[];
  new_memories?: string[];
  isDemo?: boolean;
}

export interface TownMemoryFact {
  id: string;
  text: string;
  sourceShopZh: string;
  campaignId?: CampaignId;
  createdAt: number;
}

export interface MasteredSkillRecord {
  phrase: string;
  zh: string;
  shopNameZh: string;
}

export interface InventoryItem {
  id: string;
  nameEn: string;
  nameZh: string;
  shopNameZh: string;
  emoji: string;
  acquiredAt: number;
}

export interface PlayerProgressState {
  xp: number;
  inventory: InventoryItem[];
  /** 记录每个场景最高通关的阶段 (1=剧本跟演, 2=挖空复述, 3=脱稿实战) */
  stageMastery?: Record<string, LearningStage>;
}

export interface TownMemoryState {
  facts: TownMemoryFact[];
  masteredSkills: MasteredSkillRecord[];
}

export interface ChatMessage {
  id: string;
  sender: 'npc' | 'user';
  textEn: string;
  textZh?: string;
  keywords?: string[];
  hints?: string[];
  readyToPay?: boolean;
  itemOrdered?: string;
  price?: number;
  stepIndexAtTurn?: number;
  pointedPropName?: string;
  isDemo?: boolean;
}
