import {
  BusinessState,
  DrinkId,
  DRINK_RECIPES,
  INGREDIENTS,
} from '../engine/businessEngine';
import { CustomerOrderEvent } from '../data/entrepreneurWorld';
import { ApiConfig, NpcActionType, NpcMoodType } from '../types';

export interface EntrepreneurChatMsg {
  id: string;
  sender: 'npc' | 'user';
  textEn: string;
  textZh?: string;
}

export interface MarketAiResult {
  reply_en: string;
  reply_zh: string;
  negotiation_outcome: 'none' | 'small_discount' | 'great_discount';
  /** Speech-first 多品购物车：Ben 听懂玩家想买的全部原料与数量 */
  requested_items: {
    ingredientId: 'beans' | 'milk' | 'oat_milk' | 'syrup' | 'cups';
    quantity: number;
  }[];
  quote_ready: boolean;
  skill_succeeded: boolean;
  npc_action: NpcActionType;
  npc_mood: NpcMoodType;
  gentle_tip_en?: string;
  gentle_tip_zh?: string;
}

export interface CustomerAiResult {
  reply_en: string;
  reply_zh: string;
  order_confirmed: boolean;
  accepted_substitute_drink_id?: DrinkId;
  mood_delta: -1 | 0 | 1;
  skill_succeeded: boolean;
  npc_action: NpcActionType;
  npc_mood: NpcMoodType;
  gentle_tip_en?: string;
  gentle_tip_zh?: string;
}

function normalizeEndpoint(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  return `${clean}/chat/completions`;
}

function extractJsonStringField(raw: string, field: string): string | undefined {
  const re = new RegExp(`"${field}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, 'i');
  const m = raw.match(re);
  if (!m) return undefined;
  return m[1].replace(/\\"/g, '"').replace(/\\n/g, ' ').trim();
}

function parseLooseJson<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const codeBlockMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = codeBlockMatch ? codeBlockMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;

  try {
    return JSON.parse(jsonSlice) as T;
  } catch {
    // 兜底 1：尝试用正则从残缺 JSON 中提取核心字段
    const replyEn = extractJsonStringField(candidate, 'reply_en');
    const replyZh = extractJsonStringField(candidate, 'reply_zh');
    const suggestedEn = extractJsonStringField(candidate, 'suggested_en');
    const mochiZh = extractJsonStringField(candidate, 'mochi_zh');
    const simpleEn = extractJsonStringField(candidate, 'simple_en');
    const naturalEn = extractJsonStringField(candidate, 'natural_en');

    if (replyEn || suggestedEn || simpleEn) {
      return {
        reply_en: replyEn,
        reply_zh: replyZh,
        suggested_en: suggestedEn,
        mochi_zh: mochiZh,
        simple_en: simpleEn,
        natural_en: naturalEn,
        order_confirmed: /"order_confirmed"\s*:\s*true/i.test(candidate),
        quote_ready: /"quote_ready"\s*:\s*true/i.test(candidate),
        grant_perk: /"grant_perk"\s*:\s*true/i.test(candidate),
        skill_succeeded: /"skill_succeeded"\s*:\s*true/i.test(candidate),
      } as unknown as T;
    }

    // 兜底 2：模型直接返回了纯英文自然对话（如 "Good morning! ..."），无缝直接展示，绝不报错！
    const plain = candidate
      .replace(/^["'`]+|["'`]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      reply_en: plain,
      reply_zh: '',
      suggested_en: plain,
      simple_en: plain,
      natural_en: plain,
      order_confirmed: /great|sure|sounds good|perfect|thank|coming|okay|ok/i.test(plain),
      grant_perk: true,
      skill_succeeded: true,
    } as unknown as T;
  }
}

async function callDeepSeekJson<T>(
  config: ApiConfig,
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[]
): Promise<T> {
  const endpoint = normalizeEndpoint(config.baseUrl);
  const runOnce = async (useJsonMode: boolean): Promise<string> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 16_000);
    try {
      const body: Record<string, unknown> = {
        model: config.model.trim() || 'deepseek-chat',
        messages,
        temperature: 0.65,
        max_tokens: 900,
      };
      if (useJsonMode) body.response_format = { type: 'json_object' };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey.trim()}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`API Error (${res.status})`);
      }
      const data = await res.json();
      return typeof data?.choices?.[0]?.message?.content === 'string'
        ? data.choices[0].message.content.trim()
        : '';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Request timed out (16s) — please try again');
      }
      throw err;
    } finally {
      window.clearTimeout(timer);
    }
  };

  let raw = await runOnce(true);
  if (!raw) raw = await runOnce(false);
  if (!raw) throw new Error('Empty model response');
  return parseLooseJson<T>(raw);
}

const VALID_INGREDIENTS = ['beans', 'milk', 'oat_milk', 'syrup', 'cups'] as const;
type ValidIng = (typeof VALID_INGREDIENTS)[number];

/** 从自然语言中提取所有提到的原料及各自数量（支持一次买多品，如 "beans, milk, and oat"！） */
function detectAllItemsFromText(
  text: string
): { ingredientId: ValidIng; quantity: number }[] {
  const lower = text.toLowerCase();
  const patterns: { id: ValidIng; regex: RegExp }[] = [
    { id: 'oat_milk', regex: /\b(?:(\d+|one|two|three|four|five|a|some)\s+(?:packs?\s+of\s+|boxes?\s+of\s+|cartons?\s+of\s+)?)?oat(?:\s*milk)?\b/ },
    { id: 'beans', regex: /\b(?:(\d+|one|two|three|four|five|a|some)\s+(?:packs?\s+of\s+|bags?\s+of\s+)?)?(?:coffee\s+)?beans?\b/ },
    { id: 'syrup', regex: /\b(?:(\d+|one|two|three|four|five|a|some)\s+(?:bottles?\s+of\s+)?)?(?:mint\s+syrup|mint|syrup)\b/ },
    { id: 'cups', regex: /\b(?:(\d+|one|two|three|four|five|a|some)\s+(?:packs?\s+of\s+)?)?(?:paper\s+)?cups?\b/ },
    // Match fresh/regular milk only when NOT preceded by "oat "
    { id: 'milk', regex: /(?<!oat\s)\b(?:(\d+|one|two|three|four|five|a|some)\s+(?:bottles?\s+of\s+)?)?(?:fresh\s+|regular\s+)?milk\b/ },
  ];

  const wordToNum = (w?: string): number => {
    if (!w) return 1;
    if (/^\d+$/.test(w)) return Math.min(5, Math.max(1, Number(w)));
    if (w === 'five') return 5;
    if (w === 'four') return 4;
    if (w === 'three') return 3;
    if (w === 'two') return 2;
    return 1;
  };

  const found: { ingredientId: ValidIng; quantity: number }[] = [];
  for (const p of patterns) {
    const m = lower.match(p.regex);
    if (m) {
      found.push({ ingredientId: p.id, quantity: wordToNum(m[1]) });
    }
  }
  return found;
}

function inferDiscountFromReply(
  replyEn: string,
  parsedOutcome?: string
): 'none' | 'small_discount' | 'great_discount' {
  if (parsedOutcome === 'great_discount' || parsedOutcome === 'small_discount') {
    return parsedOutcome;
  }
  const lower = replyEn.toLowerCase();
  if (/25%|20%|75\s*折|quarter off/.test(lower)) return 'great_discount';
  if (/15%|10%|85\s*折|discount|off\b/.test(lower)) return 'small_discount';
  return 'none';
}

/** 1. 原料市场：支持多品语音进货 + 折扣强同步！ */
export async function sendMarketNegotiationTurn(params: {
  config: ApiConfig;
  business: BusinessState;
  history: EntrepreneurChatMsg[];
  userText: string;
  pendingItems?: { ingredientId: ValidIng; quantity: number }[];
}): Promise<MarketAiResult> {
  const { config, business, history, userText, pendingItems = [] } = params;
  const evt = business.activeMarketEvent;
  const targetSpec = INGREDIENTS[evt.targetIngredient];

  if (!config.apiKey.trim()) {
    const lower = userText.toLowerCase();
    const detected = detectAllItemsFromText(lower);
    const items = detected.length > 0 ? detected : pendingItems;
    const mentionsDiscount =
      /discount|cheaper|deal|lower|off|best price|regular|bulk|more|expensive/.test(
        lower
      );
    const mentionsFresh = /fresh|today|quality|good/.test(lower);

    if (items.length === 0) {
      return {
        reply_en: mentionsDiscount
          ? 'Sure boss, I can give you a deal! Tell me what you need—beans, milk, oat milk, mint, or cups?'
          : 'Welcome boss! What do you need today—beans, milk, oat milk, mint, or cups?',
        reply_zh: '欢迎老板！告诉我你要买哪些——咖啡豆、鲜奶、燕麦奶、薄荷还是纸杯？',
        negotiation_outcome: mentionsDiscount ? 'small_discount' : 'none',
        requested_items: [],
        quote_ready: false,
        skill_succeeded: false,
        npc_action: 'wave',
        npc_mood: 'happy',
        gentle_tip_en: 'Try: "Some beans, milk, and oat milk, please!"',
        gentle_tip_zh: '可以直接一次说出多样品名，例如“咖啡豆、鲜奶和燕麦奶”！',
      };
    }

    const outcome: 'none' | 'small_discount' | 'great_discount' =
      mentionsDiscount && (mentionsFresh || items.length >= 3)
        ? 'great_discount'
        : mentionsDiscount || mentionsFresh
        ? 'small_discount'
        : 'none';
    const names = items.map((it) => `${it.quantity} ${INGREDIENTS[it.ingredientId].nameEn.toLowerCase()}`).join(', ');
    const pctText =
      outcome === 'great_discount'
        ? "25% off for a big order!"
        : outcome === 'small_discount'
        ? "15% off today!"
        : "Fresh and ready!";

    return {
      reply_en: `Got it—${names}! ${pctText} Tap Pay whenever you're ready!`,
      reply_zh: `收到，已为你备好！${outcome === 'great_discount' ? '给你打75折！' : outcome === 'small_discount' ? '给你打85折！' : '确认付款即可！'}`,
      negotiation_outcome: outcome,
      requested_items: items,
      quote_ready: true,
      skill_succeeded: true,
      npc_action: outcome !== 'none' ? 'jump_happy' : 'hold_item',
      npc_mood: outcome !== 'none' ? 'impressed' : 'happy',
      gentle_tip_en:
        outcome === 'none'
          ? 'Add "Could I get a small discount?" to save up to 25%!'
          : 'Great bargaining! Click Pay below to pack everything.',
      gentle_tip_zh:
        outcome === 'none'
          ? '顺口加一句 "Could I get a small discount?" 最多省 25%！'
          : '谈妥啦！点击下方绿色按钮一键结算。',
    };
  }

  const systemPrompt = `You are Uncle Ben, a warm wholesale supplier at Ben's Market in Sunny Village.
The player owns "Sunny Brew" coffee shop.
IMPORTANT: Players CAN order MULTIPLE ingredients in a single sentence (e.g. "beans, milk, and oat milk")! NEVER tell them to order one at a time!
Available ingredient IDs: "beans", "milk", "oat_milk", "syrup", "cups".
Current market event: ${evt.titleZh} (${targetSpec.nameEn} shifted by +$${evt.priceDelta}).
Previously discussed items: ${pendingItems.map((i) => `${i.quantity}x ${i.ingredientId}`).join(', ') || 'none'}.

RULES:
1. Keep reply_en short, warm, A1-A2 spoken English (<= 22 words).
2. Extract ALL requested items into "requested_items": [{"ingredient": "beans"|"milk"|"oat_milk"|"syrup"|"cups", "quantity": 1..5}]. Default quantity to 1 if unspecified for multi-item lists, or 2 if single item unspecified.
3. Set "quote_ready": true whenever requested_items has at least 1 item!
4. Set "negotiation_outcome":
   - "none": no discount requested
   - "small_discount": asked for discount or freshness (15% off — MUST match if you mention 15% off in reply_en!)
   - "great_discount": great polite negotiation / bulk / 3+ items + discount (25% off — MUST match if you mention 25% off!)
5. Return STRICT JSON ONLY:
{
  "reply_en": "string",
  "reply_zh": "string",
  "requested_items": [{"ingredient": "beans", "quantity": 1}],
  "quote_ready": true | false,
  "negotiation_outcome": "none" | "small_discount" | "great_discount",
  "skill_succeeded": true | false,
  "npc_action": "wave" | "hold_item" | "jump_happy" | "think",
  "npc_mood": "happy" | "impressed" | "thinking" | "neutral",
  "gentle_tip_en": "optional",
  "gentle_tip_zh": "optional"
}`;

  const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-6).map((m) => ({
      role: (m.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: m.textEn,
    })),
    { role: 'user', content: userText },
  ];

  const parsed = await callDeepSeekJson<
    Partial<MarketAiResult> & {
      requested_items?: { ingredient?: string; ingredientId?: string; quantity?: number }[];
    }
  >(config, messages);

  // Merge AI parsed items with deterministic text extraction so multi-item orders NEVER miss an item!
  const aiItems: { ingredientId: ValidIng; quantity: number }[] = [];
  if (Array.isArray(parsed.requested_items)) {
    for (const raw of parsed.requested_items) {
      const id = (raw.ingredientId || raw.ingredient || '') as ValidIng;
      if ((VALID_INGREDIENTS as readonly string[]).includes(id)) {
        aiItems.push({
          ingredientId: id,
          quantity: Math.max(1, Math.min(5, Math.floor(Number(raw.quantity) || 1))),
        });
      }
    }
  }
  const userDetected = detectAllItemsFromText(userText);
  const mergedMap = new Map<ValidIng, number>();
  for (const it of aiItems) mergedMap.set(it.ingredientId, it.quantity);
  for (const it of userDetected) {
    if (!mergedMap.has(it.ingredientId)) {
      mergedMap.set(it.ingredientId, it.quantity);
    }
  }
  if (mergedMap.size === 0 && pendingItems.length > 0) {
    for (const it of pendingItems) mergedMap.set(it.ingredientId, it.quantity);
  }
  const finalItems = Array.from(mergedMap.entries()).map(([ingredientId, quantity]) => ({
    ingredientId,
    quantity,
  }));

  const replyEn =
    parsed.reply_en ||
    (finalItems.length > 0
      ? `Sure thing! All packed and ready for you, boss!`
      : 'What do you need today, boss? Beans, milk, oat milk, mint, or cups?');

  // Sync discount from BOTH JSON field AND Ben's spoken reply text!
  const outcome = inferDiscountFromReply(replyEn, parsed.negotiation_outcome);

  return {
    reply_en: replyEn,
    reply_zh:
      parsed.reply_zh ||
      (finalItems.length > 0 ? '没问题老板！全都按你说的备好了，点击结算即可。' : '老板今天要买点什么？'),
    negotiation_outcome: outcome,
    requested_items: finalItems,
    quote_ready: finalItems.length > 0 && (parsed.quote_ready ?? true),
    skill_succeeded: Boolean(parsed.skill_succeeded || finalItems.length > 0),
    npc_action: parsed.npc_action || (finalItems.length > 0 ? 'hold_item' : 'wave'),
    npc_mood: parsed.npc_mood || 'happy',
    gentle_tip_en: parsed.gentle_tip_en,
    gentle_tip_zh: parsed.gentle_tip_zh,
  };
}

/** 2. 自家咖啡店：老板接待动态顾客事件 */
export async function sendCustomerServiceTurn(params: {
  config: ApiConfig;
  business: BusinessState;
  event: CustomerOrderEvent;
  history: EntrepreneurChatMsg[];
  userText: string;
  villageMemory?: string[];
}): Promise<CustomerAiResult> {
  const { config, business, event, history, userText, villageMemory = [] } = params;
  const reqRecipe = DRINK_RECIPES[event.requestedDrink.drinkId];

  // Offline / Demo fallback
  if (!config.apiKey.trim()) {
    const lower = userText.toLowerCase();

    if (event.targetSkillId === 'suggest_substitute') {
      const mentionsOut =
        /out|no oat|sold out|sorry|empty|don't have|instead|regular|classic|fresh milk|americano|latte/.test(
          lower
        );
      if (mentionsOut) {
        const subId: DrinkId = lower.includes('americano')
          ? 'iced_americano'
          : 'latte';
        const subName = DRINK_RECIPES[subId].nameEn.toLowerCase();
        return {
          reply_en: `Oh, no problem at all! A hot ${subName} sounds great instead. Thanks for letting me know!`,
          reply_zh: `哦完全没问题！那就换成热的${DRINK_RECIPES[subId].nameZh}吧，谢谢告诉我！`,
          order_confirmed: true,
          accepted_substitute_drink_id: subId,
          mood_delta: 1,
          skill_succeeded: true,
          npc_action: 'jump_happy',
          npc_mood: 'happy',
          gentle_tip_en: 'Nice recovery! "We are out of..., would you like... instead?" is super useful.',
          gentle_tip_zh: '缺货应变很稳！已更新小票为替代饮品，去吧台做杯吧。',
        };
      }
      return {
        reply_en:
          "Wait, do you have oat milk today? If not, what else do you recommend?",
        reply_zh: '等等，今天有燕麦奶吗？如果没有，你推荐换什么呀？',
        order_confirmed: false,
        mood_delta: 0,
        skill_succeeded: false,
        npc_action: 'think',
        npc_mood: 'thinking',
        gentle_tip_en: 'Sorry, we are out of oat milk. How about a classic latte?',
        gentle_tip_zh: '可以先说明没燕麦奶了，再推荐一杯经典拿铁！',
      };
    }

    if (event.targetSkillId === 'clarify_misheard') {
      const clarifies =
        /again|repeat|sorry|loud|iced|sugar|mint|americano|latte|confirm|right|did you say/.test(
          lower
        );
      if (clarifies) {
        return {
          reply_en: `Haha yeah, that truck was loud! Yes, one iced ${reqRecipe.nameEn.toLowerCase()} with less sugar, please!`,
          reply_zh: `哈哈对，那辆卡车太吵了！是的，一杯冰${reqRecipe.nameZh}、少糖，谢谢！`,
          order_confirmed: true,
          mood_delta: 1,
          skill_succeeded: true,
          npc_action: 'wave',
          npc_mood: 'happy',
          gentle_tip_en: 'Smooth confirmation! Now craft it with Ice + Less Sugar.',
          gentle_tip_zh: '复核非常自然！看小票要求去吧台出杯吧。',
        };
      }
      return {
        reply_en: "Sorry, did you catch my order? I want it iced and less sugar!",
        reply_zh: '不好意思你听清我的单子了吗？我要冰的、少糖哦！',
        order_confirmed: true,
        mood_delta: 0,
        skill_succeeded: false,
        npc_action: 'think',
        npc_mood: 'neutral',
        gentle_tip_en: 'Sorry, could you say that again?',
        gentle_tip_zh: '下次听不清时直接说 "Could you say that again?" 最自然。',
      };
    }

    if (event.targetSkillId === 'handle_rush_issue') {
      const reassures =
        /worry|worries|fast|quick|right away|minute|soon|sure|no problem|coming|now|okay|ok/.test(
          lower
        );
      if (reassures) {
        return {
          reply_en:
            "You're a lifesaver, boss! Thank you so much—I'll wait right here!",
          reply_zh: '老板你真是救星！太感谢了，我就在这儿等！',
          order_confirmed: true,
          mood_delta: 1,
          skill_succeeded: true,
          npc_action: 'jump_happy',
          npc_mood: 'love',
          gentle_tip_en: '"No worries, coming right up!" calms rushed customers fast.',
          gentle_tip_zh: '安抚得很到位！快去吧台把冰饮做出来吧。',
        };
      }
      return {
        reply_en: "Please hurry if you can! Just one iced one, regular sugar!",
        reply_zh: '能快一点就太好了！就要一杯冰的、正常糖！',
        order_confirmed: true,
        mood_delta: 0,
        skill_succeeded: false,
        npc_action: 'think',
        npc_mood: 'thinking',
        gentle_tip_en: 'No worries, I will make it right away!',
        gentle_tip_zh: '下次可以先安抚一句：“别担心，马上给您做！”',
      };
    }

    // confirm_custom_order
    const asksPref =
      /hot|iced|ice|cold|sugar|sweet|sure|okay|ok|coming|right up|milk/.test(lower);
    const tempWord = event.requestedDrink.temp === 'iced' ? 'iced' : 'hot';
    const sugarWord =
      event.requestedDrink.sugar === 'less_sugar' ? 'less sugar' : 'regular sugar';
    const tempZh = event.requestedDrink.temp === 'iced' ? '冰的' : '热的';
    const sugarZh =
      event.requestedDrink.sugar === 'less_sugar' ? '少糖' : '正常糖';

    if (asksPref) {
      return {
        reply_en: `Oh great question! Make it ${tempWord} with ${sugarWord}, please!`,
        reply_zh: `问得正好！我要${tempZh}、${sugarZh}，谢谢老板！`,
        order_confirmed: true,
        mood_delta: 1,
        skill_succeeded: true,
        npc_action: 'wave',
        npc_mood: 'happy',
        gentle_tip_en: 'Awesome! Order confirmed—craft it at your espresso bar now.',
        gentle_tip_zh: '需求确认完毕！现在看左上角小票去吧台制作即可。',
      };
    }
    return {
      reply_en: `I'd love it ${tempWord} with ${sugarWord}, please!`,
      reply_zh: `我要${tempZh}、${sugarZh}哦！`,
      order_confirmed: true,
      mood_delta: 0,
      skill_succeeded: false,
      npc_action: 'wave',
      npc_mood: 'neutral',
      gentle_tip_en: 'Hot or iced? And is regular sugar okay?',
      gentle_tip_zh: '点单时顺口问一句冷热和甜度会更专业！',
    };
  }

  const validDrinkIds: DrinkId[] = [
    'iced_americano',
    'latte',
    'oat_latte',
    'mint_mocha',
  ];

  const systemPrompt = `You are ${event.customer.name} (${event.customer.roleZh}), a customer visiting the player's cozy coffee shop "Sunny Brew".
The player is the SHOP OWNER (Boss), NOT a customer!
Your scenario: ${event.personaPrompt}
Village gossip / shared memory (optional warm reference if natural): ${villageMemory.slice(-3).join(' | ') || 'none'}
Shop's real current inventory (for context only, NEVER invent stock): beans=${business.inventory.beans}, milk=${business.inventory.milk}, oat_milk=${business.inventory.oat_milk}, syrup=${business.inventory.syrup}, cups=${business.inventory.cups}.

CRITICAL RULES:
1. Keep reply_en short, natural, friendly spoken English (1-2 sentences, <= 24 words).
2. Only ask the owner to clarify if what they said is genuinely unintelligible or missed the core point. Never lecture grammar!
3. If the owner clearly confirmed your order (or you agreed to a substitute drink), set "order_confirmed": true so they can go craft the drink.
4. If you agreed to switch to a substitute drink, set "accepted_substitute_drink_id" to one of: "latte", "iced_americano", "mint_mocha", "oat_latte". Otherwise omit it or set null.
5. Optionally include 1 short encouraging "gentle_tip_en" + "gentle_tip_zh" ONLY if there's a genuinely useful natural phrasing upgrade.
6. Return STRICT JSON ONLY:
{
  "reply_en": "string",
  "reply_zh": "string",
  "order_confirmed": true | false,
  "accepted_substitute_drink_id": null | "latte" | "iced_americano" | "mint_mocha" | "oat_latte",
  "mood_delta": -1 | 0 | 1,
  "skill_succeeded": true | false,
  "npc_action": "wave" | "jump_happy" | "think" | "idle",
  "npc_mood": "happy" | "love" | "thinking" | "neutral",
  "gentle_tip_en": "optional",
  "gentle_tip_zh": "optional"
}`;

  const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-6).map((m) => ({
      role: (m.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: m.textEn,
    })),
    { role: 'user', content: userText },
  ];

  const parsed = await callDeepSeekJson<Partial<CustomerAiResult>>(config, messages);
  const sub =
    parsed.accepted_substitute_drink_id &&
    validDrinkIds.includes(parsed.accepted_substitute_drink_id)
      ? parsed.accepted_substitute_drink_id
      : undefined;

  const rawMood = Number(parsed.mood_delta ?? 0);
  const clampedMood: -1 | 0 | 1 = rawMood > 0 ? 1 : rawMood < 0 ? -1 : 0;

  return {
    reply_en: parsed.reply_en || 'Sounds great, thank you boss!',
    reply_zh: parsed.reply_zh || '听起来很棒，谢谢老板！',
    order_confirmed: Boolean(parsed.order_confirmed),
    accepted_substitute_drink_id: sub,
    mood_delta: clampedMood,
    skill_succeeded: Boolean(parsed.skill_succeeded || parsed.order_confirmed),
    npc_action: parsed.npc_action || 'wave',
    npc_mood: parsed.npc_mood || 'happy',
    gentle_tip_en: parsed.gentle_tip_en,
    gentle_tip_zh: parsed.gentle_tip_zh,
  };
}

/** 3. 创业经营按需中文急救：将中文想法转为 2 句简洁地道口语 */
export async function translateEntrepreneurChineseHelp(params: {
  config: ApiConfig;
  chineseText: string;
  contextDesc: string;
}): Promise<{ simple_en: string; natural_en: string }> {
  const { config, chineseText, contextDesc } = params;
  const cleaned = chineseText.trim();

  if (!config.apiKey.trim()) {
    if (/燕麦|卖光|没有|缺/.test(cleaned)) {
      return {
        simple_en: 'Sorry, no oat milk today. Regular milk okay?',
        natural_en: 'Sorry, we are out of oat milk. Would you like a classic latte instead?',
      };
    }
    if (/折扣|便宜|讲价|少算|贵/.test(cleaned)) {
      return {
        simple_en: 'Can you give me a discount?',
        natural_en: 'Could you give me a small discount if I buy a few more?',
      };
    }
    if (/再说|听清|吵/.test(cleaned)) {
      return {
        simple_en: 'Sorry, can you say that again?',
        natural_en: 'Sorry, it was a bit loud—could you repeat your order?',
      };
    }
    if (/冰|热|糖/.test(cleaned)) {
      return {
        simple_en: 'Hot or iced? Less sugar?',
        natural_en: 'Would you like that hot or iced, and is regular sugar okay?',
      };
    }
    return {
      simple_en: 'Sure! Coming right up.',
      natural_en: 'No worries at all, I will get that ready for you right away!',
    };
  }

  const parsed = await callDeepSeekJson<{
    simple_en?: string;
    natural_en?: string;
  }>(config, [
    {
      role: 'system',
      content: `Translate the user's Chinese intent into two short spoken English sentences for this coffee shop owner context: ${contextDesc}.
Return STRICT JSON ONLY: {"simple_en": "very simple <=10 words", "natural_en": "warm natural spoken English <=16 words"}`,
    },
    { role: 'user', content: cleaned },
  ]);

  return {
    simple_en: parsed.simple_en || 'Sure, no problem!',
    natural_en: parsed.natural_en || 'Sure thing, let me take care of that right away!',
  };
}

export interface CasualChatAiResult {
  reply_en: string;
  reply_zh: string;
  grant_perk: boolean;
  skill_succeeded: boolean;
  npc_action: NpcActionType;
  npc_mood: NpcMoodType;
  gentle_tip_en?: string;
  gentle_tip_zh?: string;
}

/** 4. 农场劳作交流（邻居 Rose：聊种什么、浇水技巧，聊完送加速/种子） */
export async function sendFarmChatTurn(params: {
  config: ApiConfig;
  business: BusinessState;
  history: EntrepreneurChatMsg[];
  userText: string;
}): Promise<CasualChatAiResult> {
  const { config, business, history, userText } = params;
  const growingCount = business.plots.filter((p) => p.stage === 'watered').length;
  const ripeCount = business.plots.filter((p) => p.stage === 'ready').length;

  if (!config.apiKey.trim()) {
    const words = userText.trim().split(/\s+/).filter(Boolean).length;
    const good = words >= 3;
    return {
      reply_en: good
        ? "Lovely! Coffee beans love warm sun and quick water. Let me help loosen the soil for you!"
        : "Nice! Growing beans or oats today? Give them plenty of water!",
      reply_zh: good
        ? '真棒！咖啡豆最喜欢阳光和及时浇水了。我来顺手帮你松松土！'
        : '不错呀！今天种咖啡豆还是燕麦？记得多浇水哦！',
      grant_perk: true,
      skill_succeeded: good,
      npc_action: good ? 'jump_happy' : 'wave',
      npc_mood: good ? 'happy' : 'neutral',
      gentle_tip_en: 'I am growing coffee beans for my shop!',
      gentle_tip_zh: '地道表达：“我在给自己的小店种咖啡豆！”',
    };
  }

  const parsed = await callDeepSeekJson<Partial<CasualChatAiResult>>(config, [
    {
      role: 'system',
      content: `You are Rose, a cheerful farmer neighbor leaning by the fence of the player's small farm.
Farm status: ${growingCount} plots growing, ${ripeCount} plots ripe.
Chat warmly in VERY SIMPLE everyday English (A1-A2, <= 20 words). Ask or comment about crops, watering, sun, or their coffee shop.
If the player replies naturally (even simply), set grant_perk=true and skill_succeeded=true.
Return STRICT JSON ONLY:
{"reply_en":"string","reply_zh":"string","grant_perk":true|false,"skill_succeeded":true|false,"npc_action":"wave"|"jump_happy"|"think","npc_mood":"happy"|"love"|"neutral","gentle_tip_en":"optional","gentle_tip_zh":"optional"}`,
    },
    ...history.slice(-6).map((m) => ({
      role: (m.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: m.textEn,
    })),
    { role: 'user', content: userText },
  ]);

  return {
    reply_en: parsed.reply_en || 'Your little farm looks so lively today! Keep watering!',
    reply_zh: parsed.reply_zh || '你的小农场今天生机勃勃的！记得按时浇水哦！',
    grant_perk: Boolean(parsed.grant_perk ?? true),
    skill_succeeded: Boolean(parsed.skill_succeeded ?? true),
    npc_action: parsed.npc_action || 'wave',
    npc_mood: parsed.npc_mood || 'happy',
    gentle_tip_en: parsed.gentle_tip_en,
    gentle_tip_zh: parsed.gentle_tip_zh,
  };
}

/** 5. 街区广场日常寒暄（邻居 Leo：周末去哪了、天气、近况、爱好） */
export async function sendSmallTalkTurn(params: {
  config: ApiConfig;
  topicPrompt: string;
  history: EntrepreneurChatMsg[];
  userText: string;
}): Promise<CasualChatAiResult> {
  const { config, topicPrompt, history, userText } = params;

  if (!config.apiKey.trim()) {
    const words = userText.trim().split(/\s+/).filter(Boolean).length;
    const good = words >= 3;
    return {
      reply_en: good
        ? "Haha sounds awesome! I'll definitely tell my friends to visit your coffee shop today!"
        : "Oh nice! Sounds relaxing. Catch you at your coffee shop later!",
      reply_zh: good
        ? '哈哈听起来太棒了！我今天一定叫朋友们去你咖啡店捧场！'
        : '哦真不错！听起来很放松，晚点去你咖啡店找你聊！',
      grant_perk: good,
      skill_succeeded: good,
      npc_action: good ? 'jump_happy' : 'wave',
      npc_mood: good ? 'love' : 'happy',
      gentle_tip_en: 'My weekend was great! I stayed home and watched a movie.',
      gentle_tip_zh: '聊周末万能句：“我周末很棒，在家看了场电影。”',
    };
  }

  const parsed = await callDeepSeekJson<Partial<CasualChatAiResult>>(config, [
    {
      role: 'system',
      content: `You are Leo, a friendly young neighbor strolling in Sunny Village Square.
Current small-talk topic: ${topicPrompt}.
Talk like a real warm neighbor using SIMPLE everyday spoken English (A1-A2, <= 22 words).
Respond to whatever the player actually shares (e.g., their weekend, plans, weather, feelings) with genuine curiosity!
If the player shared a real thought (3+ words), set grant_perk=true (you'll recommend their shop to friends!) and skill_succeeded=true.
Return STRICT JSON ONLY:
{"reply_en":"string","reply_zh":"string","grant_perk":true|false,"skill_succeeded":true|false,"npc_action":"wave"|"jump_happy"|"think","npc_mood":"happy"|"love"|"neutral","gentle_tip_en":"optional","gentle_tip_zh":"optional"}`,
    },
    ...history.slice(-6).map((m) => ({
      role: (m.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: m.textEn,
    })),
    { role: 'user', content: userText },
  ]);

  return {
    reply_en: parsed.reply_en || 'That sounds lovely! See you at your coffee shop soon!',
    reply_zh: parsed.reply_zh || '听起来真不错！回头去你咖啡店串门！',
    grant_perk: Boolean(parsed.grant_perk ?? true),
    skill_succeeded: Boolean(parsed.skill_succeeded ?? true),
    npc_action: parsed.npc_action || 'wave',
    npc_mood: parsed.npc_mood || 'happy',
    gentle_tip_en: parsed.gentle_tip_en,
    gentle_tip_zh: parsed.gentle_tip_zh,
  };
}

export interface MochiWhisperResult {
  mochi_zh: string;
  suggested_en: string;
  keywords: string[];
  cloze_en: string;
}

/** 6. 3D 店猫搭档 Mochi：玩家用中文悄悄问 Mochi 怎么回复，Mochi 轻声教一句极简地道英文 */
export async function askMochiBuddy(params: {
  config: ApiConfig;
  userChineseQuery: string;
  npcName: string;
  lastNpcLineEn: string;
  contextDesc: string;
  fallbackHint: { fullEn: string; keywords: string[]; clozeEn: string };
}): Promise<MochiWhisperResult> {
  const {
    config,
    userChineseQuery,
    npcName,
    lastNpcLineEn,
    contextDesc,
    fallbackHint,
  } = params;
  const q = userChineseQuery.trim();

  if (!config.apiKey.trim()) {
    if (/燕麦|卖光|没有|缺|换/.test(q)) {
      return {
        mochi_zh: `喵~ 老板，直接这样温柔告诉 ${npcName} 就行：`,
        suggested_en: 'Sorry, we are out of oat milk. Classic latte okay?',
        keywords: ['out of oat milk', 'classic latte'],
        cloze_en: 'Sorry, we are [out of] oat milk. [Classic latte] okay?',
      };
    }
    if (/买|豆|奶|杯|打折|便宜|讲价/.test(q)) {
      return {
        mochi_zh: `喵~ 跟 ${npcName} 这样报单顺便砍价最管用：`,
        suggested_en: 'Two packs of oat milk, please. Can I get a small discount?',
        keywords: ['two packs', 'oat milk', 'small discount'],
        cloze_en: '[Two packs] of oat milk, please. Any [small discount]?',
      };
    }
    if (/周末|玩|家|公园|电影|累/.test(q)) {
      return {
        mochi_zh: `喵~ 老板可以这样轻松回 ${npcName}：`,
        suggested_en: 'My weekend was great! I stayed home and relaxed.',
        keywords: ['weekend', 'stayed home', 'relaxed'],
        cloze_en: 'My [weekend] was great! I [stayed home] and relaxed.',
      };
    }
    if (/热|冰|糖|甜/.test(q)) {
      return {
        mochi_zh: `喵~ 顺口确认冷热和甜度，超像专业老板：`,
        suggested_en: 'Sure! Hot or iced, and is regular sugar okay?',
        keywords: ['Hot or iced', 'regular sugar'],
        cloze_en: 'Sure! [Hot or iced], and is [regular sugar] okay?',
      };
    }
    if (/再说|听清|吵/.test(q)) {
      return {
        mochi_zh: `喵~ 没听清大方让对方再说一遍就好啦：`,
        suggested_en: 'Sorry, could you say that again, please?',
        keywords: ['Sorry', 'say that again'],
        cloze_en: '[Sorry], could you [say that again], please?',
      };
    }
    return {
      mochi_zh: `喵~ 老板别慌，先跟着我念这句回给 ${npcName}：`,
      suggested_en: fallbackHint.fullEn,
      keywords: fallbackHint.keywords,
      cloze_en: fallbackHint.clozeEn,
    };
  }

  const parsed = await callDeepSeekJson<Partial<MochiWhisperResult>>(config, [
    {
      role: 'system',
      content: `You are Mochi, a cute orange shop-cat barista buddy wearing a tiny green apron, helping your boss (a Chinese learner) run Sunny Brew coffee shop.
The boss whispered to you in Chinese asking what to say to ${npcName}.
Context: ${contextDesc}
${npcName} just said: "${lastNpcLineEn}"

RULES:
1. Reply warmly as Mochi in 1 tiny Chinese sentence ("mochi_zh", start with "喵~" or "老板，", <= 24 Chinese chars).
2. Give 1 VERY SIMPLE, natural, easy-to-speak English sentence ("suggested_en", A1-A2 level, <= 13 words) that directly conveys what the boss wants to say!
3. Give 2-3 short "keywords" and a "cloze_en" (with 2 words wrapped in [brackets]) from suggested_en.
4. Return STRICT JSON ONLY:
{"mochi_zh":"string","suggested_en":"string","keywords":["w1","w2"],"cloze_en":"string"}`,
    },
    {
      role: 'user',
      content: q || '我不知道怎么回复这句话，帮帮我',
    },
  ]);

  const en = parsed.suggested_en?.trim() || fallbackHint.fullEn;
  return {
    mochi_zh: parsed.mochi_zh?.trim() || `喵~ 老板，直接这样跟 ${npcName} 说：`,
    suggested_en: en,
    keywords:
      Array.isArray(parsed.keywords) && parsed.keywords.length > 0
        ? parsed.keywords.slice(0, 3)
        : fallbackHint.keywords,
    cloze_en: parsed.cloze_en?.trim() || fallbackHint.clozeEn,
  };
}

export interface SpokenLogEntry {
  npcName: string;
  userText: string;
  npcReply: string;
}

export interface MochiDebriefCard {
  praise_zh: string;
  upgrades: {
    original_en: string;
    better_en: string;
    why_zh: string;
  }[];
}

/** 7. 店猫 Mochi 互动复盘：基于今日真实原话生成温暖夸奖 + 1~2 句最值钱的口语升级 */
export async function generateMochiDebrief(params: {
  config: ApiConfig;
  logs: SpokenLogEntry[];
}): Promise<MochiDebriefCard> {
  const { config, logs } = params;
  const sampleLogs = logs.slice(-8);

  if (sampleLogs.length === 0) {
    return {
      praise_zh: '喵~ 老板今天刚开张！先去和顾客或 Ben 聊两句，我再帮你把原话记在小本本上复盘哦！',
      upgrades: [
        {
          original_en: '（开店必备热身句）',
          better_en: 'Hi! Would you like it hot or iced?',
          why_zh: '开店接单最常用的第一句，简单又有礼貌！',
        },
      ],
    };
  }

  if (!config.apiKey.trim()) {
    const first = sampleLogs[sampleLogs.length - 1];
    return {
      praise_zh: `喵~ 老板今天超棒，已经勇敢开口说了 ${sampleLogs.length} 句英文！我帮你挑了最值钱的 1 句一起升级：`,
      upgrades: [
        {
          original_en: first.userText,
          better_en: /discount|bean|milk|oat/i.test(first.userText)
            ? "I'd like some beans, milk, and oat milk. Could you give me a small discount?"
            : 'Sorry, we are out of oat milk. Would you like a classic latte instead?',
          why_zh: '把语气放得更柔和自然，老外一听就会觉得非常地道！',
        },
      ],
    };
  }

  const transcript = sampleLogs
    .map((l, i) => `${i + 1}. To ${l.npcName} — Boss said: "${l.userText}" | ${l.npcName} replied: "${l.npcReply}"`)
    .join('\n');

  const parsed = await callDeepSeekJson<Partial<MochiDebriefCard>>(config, [
    {
      role: 'system',
      content: `You are Mochi, the adorable orange shop-cat barista buddy reviewing today's English conversations with your boss!
Rules:
1. "praise_zh": Warm, cute 1-2 sentence Chinese praise mentioning something specific the boss did well today (start with "喵~").
2. "upgrades": Pick 1 to 2 MOST valuable real sentences the boss actually said today. For each:
   - "original_en": exact quote the boss said
   - "better_en": natural, simple spoken English upgrade (A2-B1, <= 16 words)
   - "why_zh": 1 friendly, plain-Chinese tip (NO dry textbook jargon!)
3. Return STRICT JSON ONLY:
{"praise_zh":"string","upgrades":[{"original_en":"string","better_en":"string","why_zh":"string"}]}`,
    },
    { role: 'user', content: transcript },
  ]);

  const upgrades =
    Array.isArray(parsed.upgrades) && parsed.upgrades.length > 0
      ? parsed.upgrades.slice(0, 2)
      : [
          {
            original_en: sampleLogs[0].userText,
            better_en: "Could I get a small discount if I buy these together?",
            why_zh: '用 Could I get... 开头会比直接要显得更地道自然～',
          },
        ];

  return {
    praise_zh:
      parsed.praise_zh ||
      `喵~ 老板今天一共开口了 ${sampleLogs.length} 句，越说越顺啦！`,
    upgrades,
  };
}

/** 8. 店猫 Mochi 复盘自由追问（双向交互私教） */
export async function chatMochiDebriefFollowup(params: {
  config: ApiConfig;
  logs: SpokenLogEntry[];
  history: { sender: 'mochi' | 'user'; text: string }[];
  question: string;
}): Promise<{ reply_zh: string; sample_en?: string }> {
  const { config, logs, history, question } = params;
  const q = question.trim();

  if (!config.apiKey.trim()) {
    if (/a\s*bean|复数|加\s*a/i.test(q)) {
      return {
        reply_zh: '喵~ 因为 beans（咖啡豆）通常是好多颗一起买，所以前面用 some beans 而不是 a beans 哦！',
        sample_en: 'I would like some coffee beans, please.',
      };
    }
    return {
      reply_zh: '喵~ 好问题！口语里只要语气礼貌、核心词说清楚，老外就完全能听懂。你可以试试下面这句：',
      sample_en: 'Could you give me a small discount, please?',
    };
  }

  const transcript = logs
    .slice(-6)
    .map((l) => `To ${l.npcName}: "${l.userText}" -> "${l.npcReply}"`)
    .join('\n');

  const parsed = await callDeepSeekJson<{ reply_zh?: string; sample_en?: string }>(
    config,
    [
      {
        role: 'system',
        content: `You are Mochi, a cute, encouraging orange shop-cat English coach chatting with your boss after closing the coffee shop.
Today's real log:\n${transcript || '(none yet)'}
Answer the boss's question warmly in concise Chinese ("reply_zh", <= 65 Chinese chars, cute cat tone starting with "喵~") and optionally provide 1 short English example ("sample_en").
Return STRICT JSON ONLY: {"reply_zh":"string","sample_en":"optional short English sentence"}`,
      },
      ...history.slice(-4).map((m) => ({
        role: (m.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        content: m.text,
      })),
      { role: 'user', content: q },
    ]
  );

  return {
    reply_zh: parsed.reply_zh || '喵~ 这个问题问得真好，多开口练两次就会脱口而出啦！',
    sample_en: parsed.sample_en,
  };
}

/** 9. 新增三大特色 NPC 对话（烘焙师 Mia / 美食博主 Emma / 湖畔老船长 Gus） */
export async function sendSpecialNpcTurn(params: {
  config: ApiConfig;
  npcId: 'mia' | 'emma' | 'gus';
  history: EntrepreneurChatMsg[];
  userText: string;
  hasCompass?: boolean;
}): Promise<CasualChatAiResult> {
  const { config, npcId, history, userText, hasCompass } = params;
  const words = userText.trim().split(/\s+/).filter(Boolean).length;

  if (!config.apiKey.trim()) {
    const good = words >= 3;
    if (npcId === 'mia') {
      return {
        reply_en: good
          ? "Oh wonderful! Let's partner up! Take this Croissant Box and the Lakeside Pier Key for Captain Gus!"
          : 'Lovely! Would you like to pair my warm croissants with your coffee shop?',
        reply_zh: good
          ? '太棒了！我们正式联名合作吧！拿好这盒可颂联名礼盒，还有这把南边湖畔栈桥钥匙！'
          : '真好呀！想不想把我的热可颂和你的咖啡店组成甜点套餐？',
        grant_perk: good,
        skill_succeeded: good,
        npc_action: good ? 'jump_happy' : 'wave',
        npc_mood: good ? 'love' : 'happy',
        gentle_tip_en: 'Let us partner up and sell coffee with your croissants!',
        gentle_tip_zh: '谈合作万能句：“我们联名把咖啡和你的可颂配在一起卖吧！”',
      };
    }
    if (npcId === 'emma') {
      return {
        reply_en: good
          ? "OMG I love your founder story! Here is a $20 sponsorship grant for Sunny Brew—I'm posting about your shop tonight!"
          : 'Tell me more! What makes your little coffee shop special?',
        reply_zh: good
          ? '天哪我太喜欢你的创业故事了！这是 $20 探店赞助金，我今晚就发帖推荐你的 Sunny Brew！'
          : '再多跟我说说！你的小咖啡馆最特别的地方是什么呀？',
        grant_perk: good,
        skill_succeeded: good,
        npc_action: good ? 'jump_happy' : 'wave',
        npc_mood: good ? 'love' : 'impressed',
        gentle_tip_en: 'I grow fresh beans on my farm and brew warm lattes every morning!',
        gentle_tip_zh: '介绍小店亮点的地道表达！',
      };
    }
    return {
      reply_en: good
        ? hasCompass
          ? "Ahoy! You found my brass compass and shared a great dream! Take these Golden Beans and $25, legend!"
          : "Haha what a fine travel dream! By the way, if you spot my glowing brass compass by the shore, bring it to me!"
        : 'Ahoy friend! Where in the world would you love to travel someday?',
      reply_zh: good
        ? hasCompass
          ? '哈哈老伙计！你找回了我的罗盘还分享了很棒的旅行梦！收下蓝山黄金豆和 $25，你是小镇传奇！'
          : '哈哈真棒的旅行梦想！对了，如果在湖边看到我发光的黄铜罗盘，记得帮我捡回来！'
        : '你好朋友！你将来最想去世界上的哪里旅行呀？',
      grant_perk: good,
      skill_succeeded: good,
      npc_action: good ? 'jump_happy' : 'wave',
      npc_mood: good ? 'love' : 'happy',
      gentle_tip_en: 'I want to travel to the beach and try local coffee around the world!',
      gentle_tip_zh: '聊梦想旅行地的自然表达！',
    };
  }

  const personaMap = {
    mia: `You are Mia, a cheerful British baker running Mia's Bakery east of the player's coffee shop.
You want to partner with the player to sell Croissant + Coffee combos (+$3.5/cup) and give them the Lakeside Pier Key.
Keep reply_en warm, simple A1-A2 English (<= 22 words). If the player expresses interest in partnering or buying croissants (3+ words), set grant_perk=true and skill_succeeded=true!`,
    emma: `You are Emma, an enthusiastic food blogger visiting Sunny Village Fountain Square.
You love supporting young coffee shop founders! Ask about their shop story or favorite drink.
Keep reply_en warm, simple A1-A2 English (<= 22 words). If the player shares anything about their shop/coffee (3+ words), praise them warmly, say you'll sponsor $20 for Sunny Brew, and set grant_perk=true and skill_succeeded=true!`,
    gus: `You are Captain Gus, a hearty friendly sailor on Sunny Lake Pier who loves hearing travel stories and dreams.
${hasCompass ? 'The player is also returning your lost brass compass! Thank them enthusiastically and award them Golden Beans & $25!' : 'Ask them about their dream travel destination, and mention you dropped a glowing compass nearby.'}
Keep reply_en warm, simple A1-A2 English (<= 22 words). If they share a travel thought (3+ words), set grant_perk=true and skill_succeeded=true!`,
  };

  const parsed = await callDeepSeekJson<Partial<CasualChatAiResult>>(config, [
    {
      role: 'system',
      content: `${personaMap[npcId]}
Return STRICT JSON ONLY:
{"reply_en":"string","reply_zh":"string","grant_perk":true|false,"skill_succeeded":true|false,"npc_action":"wave"|"jump_happy"|"think","npc_mood":"happy"|"love"|"impressed","gentle_tip_en":"optional","gentle_tip_zh":"optional"}`,
    },
    ...history.slice(-6).map((m) => ({
      role: (m.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: m.textEn,
    })),
    { role: 'user', content: userText },
  ]);

  return {
    reply_en: parsed.reply_en || 'That sounds wonderful, friend!',
    reply_zh: parsed.reply_zh || '听起来太棒了，朋友！',
    grant_perk: Boolean(parsed.grant_perk ?? words >= 3),
    skill_succeeded: Boolean(parsed.skill_succeeded ?? words >= 3),
    npc_action: parsed.npc_action || 'jump_happy',
    npc_mood: parsed.npc_mood || 'love',
    gentle_tip_en: parsed.gentle_tip_en,
    gentle_tip_zh: parsed.gentle_tip_zh,
  };
}
