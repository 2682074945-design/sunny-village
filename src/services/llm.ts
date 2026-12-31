import {
  AiTurnResponse,
  ApiConfig,
  ChatMessage,
  ChineseHelpResponse,
  CounterProp,
  DebriefReport,
  NpcActionType,
  NpcMoodType,
  NpcScenario,
  PropVisualType,
  TownMemoryFact,
} from '../types';

const STORAGE_KEY = 'lingo_town_api_config_v2';
const PHRASEBOOK_KEY = 'lingo_town_phrasebook_v1';

export function loadApiConfig(fallback: ApiConfig): ApiConfig {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem('lingo_town_api_config_v1');
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function saveApiConfig(config: ApiConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveToPhrasebook(items: { en: string; zh: string }[]): void {
  try {
    const raw = localStorage.getItem(PHRASEBOOK_KEY);
    const existing: { en: string; zh: string }[] = raw ? JSON.parse(raw) : [];
    const seen = new Set(existing.map((e) => e.en.toLowerCase()));
    const merged = [...existing];
    for (const item of items) {
      if (!seen.has(item.en.toLowerCase())) {
        merged.push(item);
        seen.add(item.en.toLowerCase());
      }
    }
    localStorage.setItem(PHRASEBOOK_KEY, JSON.stringify(merged.slice(-80)));
  } catch {
    // Ignore
  }
}

function normalizeEndpoint(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  return `${clean}/chat/completions`;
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
  return JSON.parse(jsonSlice) as T;
}

async function callOpenAiJson(params: {
  config: ApiConfig;
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
  maxTokens?: number;
  temperature?: number;
}): Promise<string> {
  const { config, messages, maxTokens = 900, temperature = 0.7 } = params;
  const endpoint = normalizeEndpoint(config.baseUrl);

  const requestOnce = async (useJsonMode: boolean): Promise<string> => {
    const body: Record<string, unknown> = {
      model: config.model.trim() || 'deepseek-chat',
      messages,
      temperature,
      max_tokens: maxTokens,
    };
    if (useJsonMode) {
      body.response_format = { type: 'json_object' };
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`API 错误 (${res.status}): ${errText.slice(0, 180) || res.statusText}`);
    }

    const data = await res.json();
    const msg = data?.choices?.[0]?.message;
    return typeof msg?.content === 'string' ? msg.content.trim() : '';
  };

  let content = await requestOnce(true);
  if (!content) {
    content = await requestOnce(false);
  }
  if (!content) {
    throw new Error('模型返回内容为空，请重试或检查模型名称（推荐 deepseek-chat）');
  }
  return content;
}

export async function testApiConnection(
  config: ApiConfig
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  if (!config.apiKey.trim()) {
    return { ok: false, latencyMs: 0, message: '请先填写 API Key' };
  }
  if (!config.baseUrl.trim() || !config.model.trim()) {
    return { ok: false, latencyMs: 0, message: '请填写完整的 Base URL 和模型名称' };
  }

  const endpoint = normalizeEndpoint(config.baseUrl);
  const start = performance.now();

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model.trim(),
        messages: [{ role: 'user', content: 'Say "OK" in one word.' }],
        max_tokens: 10,
        temperature: 0,
      }),
    });

    const latencyMs = Math.round(performance.now() - start);
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        ok: false,
        latencyMs,
        message: `HTTP ${res.status}: ${errText.slice(0, 140) || res.statusText}`,
      };
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content ?? 'OK';
    return {
      ok: true,
      latencyMs,
      message: `连接成功 (${latencyMs}ms) · 返回: ${String(content).slice(0, 30)}`,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      latencyMs,
      message: `请求失败（检查网络/CORS/Base URL）: ${msg}`,
    };
  }
}

/**
 * 本地快速检测玩家是否亲口用出了本局的「目标技能牌」
 */
/**
 * 智能动作与 3D 实物演出兜底推断：
 * 即使模型省略了 npc_action / show_prop，也根据台词自动触发举起面包/咖啡/热气动画！
 */
export function inferPerformanceFallback(params: {
  scenario: NpcScenario;
  replyEn: string;
  pointedProp?: CounterProp | null;
  readyToPay?: boolean;
  hesitated?: boolean;
  usedSkillCount?: number;
  rawAction?: string;
  rawProp?: string;
  rawMood?: string;
}): {
  npc_action: NpcActionType;
  show_prop: PropVisualType | 'none';
  npc_mood: NpcMoodType;
} {
  const {
    scenario,
    replyEn,
    pointedProp,
    readyToPay,
    hesitated,
    usedSkillCount = 0,
    rawAction,
    rawProp,
    rawMood,
  } = params;

  const lower = replyEn.toLowerCase();
  const validProps: PropVisualType[] = [
    'cup',
    'iced_cup',
    'oat_milk',
    'croissant',
    'cinnamon_roll',
    'bread_loaf',
    'lozenge_box',
    'pill_bottle',
    'vit_c',
    'laptop',
    'prd_doc',
    'chart_tablet',
    'sticky_notes',
    'offer_folder',
  ];
  const validActions: NpcActionType[] = [
    'idle',
    'wave',
    'hold_item',
    'warm_oven',
    'hand_over',
    'jump_happy',
    'think',
  ];
  const validMoods: NpcMoodType[] = [
    'neutral',
    'happy',
    'love',
    'thinking',
    'impressed',
  ];

  // 1. 推断要拿在手里的 3D 实物
  let prop: PropVisualType | 'none' =
    rawProp && validProps.includes(rawProp as PropVisualType)
      ? (rawProp as PropVisualType)
      : 'none';

  if (prop === 'none') {
    if (pointedProp) prop = pointedProp.visualType;
    else if (lower.includes('oat milk') || lower.includes('oat')) prop = 'oat_milk';
    else if (lower.includes('iced') || lower.includes('latte')) prop = 'iced_cup';
    else if (lower.includes('flat white') || lower.includes('coffee') || lower.includes('black'))
      prop = 'cup';
    else if (lower.includes('croissant')) prop = 'croissant';
    else if (lower.includes('cinnamon') || lower.includes('roll')) prop = 'cinnamon_roll';
    else if (lower.includes('sourdough') || lower.includes('loaf') || lower.includes('bread'))
      prop = 'bread_loaf';
    else if (lower.includes('lozenge') || lower.includes('throat')) prop = 'lozenge_box';
    else if (lower.includes('pain') || lower.includes('medicine') || lower.includes('non-drowsy'))
      prop = 'pill_bottle';
    else if (lower.includes('vitamin')) prop = 'vit_c';
    else if (lower.includes('offer') || lower.includes('recommend')) prop = 'offer_folder';
    else if (lower.includes('retention') || lower.includes('metric') || lower.includes('chart') || lower.includes('82') || lower.includes('cost'))
      prop = 'chart_tablet';
    else if (lower.includes('prd') || lower.includes('brief') || lower.includes('spec') || lower.includes('plan'))
      prop = 'prd_doc';
    else if (lower.includes('figma') || lower.includes('flow') || lower.includes('ticket') || lower.includes('scope'))
      prop = 'sticky_notes';
    else if (lower.includes('latency') || lower.includes('demo') || lower.includes('roadmap') || lower.includes('streaming'))
      prop = 'laptop';
    else if (readyToPay && scenario.counterProps[0]) prop = scenario.counterProps[0].visualType;
  }

  // 2. 推断动作
  let action: NpcActionType =
    rawAction && validActions.includes(rawAction as NpcActionType)
      ? (rawAction as NpcActionType)
      : 'idle';

  if (action === 'idle') {
    if (hesitated) action = 'think';
    else if (lower.includes('warm') || lower.includes('oven') || lower.includes('hot'))
      action = 'warm_oven';
    else if (readyToPay) action = 'hand_over';
    else if (prop !== 'none') action = 'hold_item';
    else if (usedSkillCount > 0) action = 'jump_happy';
    else action = 'wave';
  }

  // 3. 推断头顶情绪气泡
  let mood: NpcMoodType =
    rawMood && validMoods.includes(rawMood as NpcMoodType)
      ? (rawMood as NpcMoodType)
      : 'happy';
  if (hesitated) mood = 'thinking';
  else if (usedSkillCount > 0) mood = 'impressed';
  else if (readyToPay) mood = 'love';

  return { npc_action: action, show_prop: prop, npc_mood: mood };
}

export function detectLocalUsedSkills(
  scenario: NpcScenario,
  userText: string
): string[] {
  const lower = userText.toLowerCase();
  return scenario.targetSkills
    .filter((sk) =>
      sk.matchPatterns.some((pat) => lower.includes(pat.toLowerCase()))
    )
    .map((sk) => sk.id);
}

function buildDemoStepResponse(
  scenario: NpcScenario,
  currentStepIndex: number,
  userText: string,
  pointedProp?: CounterProp | null,
  townMemoryFacts?: TownMemoryFact[]
): AiTurnResponse {
  const lower = userText.toLowerCase();
  const nextStep =
    scenario.steps[Math.min(currentStepIndex + 1, scenario.steps.length - 1)];
  const usedLocal = detectLocalUsedSkills(scenario, userText);

  if (pointedProp) {
    return {
      reply_en: `Oh, you're pointing at our ${pointedProp.nameEn.toLowerCase()}! That's $${(pointedProp.price ?? 4.5).toFixed(2)} and super popular today—want me to grab one for you?`,
      reply_zh: `哦，你指的这个是我们的${pointedProp.nameZh}！价格是 $${(pointedProp.price ?? 4.5).toFixed(2)}，今天特别受欢迎——要来一份吗？`,
      step_passed: currentStepIndex === 0,
      ready_to_pay: false,
      keywords: nextStep.keywords,
      hints: nextStep.sampleSentences,
      used_skill_ids: usedLocal,
      item_ordered: pointedProp.nameEn,
      price: pointedProp.price,
    };
  }

  const matchedItem =
    scenario.menu.find((m) =>
      m.name
        .toLowerCase()
        .split(' ')
        .some((w) => w.length > 2 && lower.includes(w))
    ) ?? scenario.menu[0];

  const memNote =
    townMemoryFacts && townMemoryFacts.length > 0 && currentStepIndex === 0
      ? ` By the way, word travels fast in town—I heard about your visit earlier!`
      : '';

  if (scenario.campaignId === 'pm_office') {
    const curStep =
      scenario.steps[Math.min(currentStepIndex, scenario.steps.length - 1)];
    if (currentStepIndex === 0) {
      return {
        reply_en:
          scenario.id === 'pm-day2-standup'
            ? 'Calendar sync is slipping by 2 days. Should we cut it for Friday?'
            : scenario.id === 'pm-day3-prd'
              ? 'Popups slow users down though! Why keep a confirm step?'
              : scenario.id === 'pm-day4-metrics'
                ? 'I see 82% success, so why did Day-1 retention drop 5%?'
                : scenario.id === 'pm-day5-demo'
                  ? 'Strong results! How did you balance speed and UX quality?'
                  : 'Our users waste 30 minutes after meetings. Want to sync with Kevin tomorrow?',
        reply_zh:
          scenario.id === 'pm-day2-standup'
            ? '日历同步要延期两天，我们要不要为了周五先砍掉它？'
            : scenario.id === 'pm-day3-prd'
              ? '弹窗会拖慢用户体验呀！为什么要留确认步骤？'
              : scenario.id === 'pm-day4-metrics'
                ? '成功率有 82%，那为什么次日留存掉了 5%？'
                : scenario.id === 'pm-day5-demo'
                  ? '战果不错！你是怎么平衡开发速度和体验质量的？'
                  : '用户每次开完会都要浪费 30 分钟写纪要。明天要找 Kevin 对齐吗？',
        step_passed: true,
        ready_to_pay: false,
        keywords: nextStep.keywords,
        hints: nextStep.sampleSentences,
        used_skill_ids: usedLocal,
      };
    }
    if (currentStepIndex === 1) {
      return {
        reply_en:
          scenario.id === 'pm-day2-standup'
            ? 'Smart trade-off! One catch—P95 latency is 6 seconds. Any UX fix?'
            : scenario.id === 'pm-day3-prd'
              ? 'Fair point on hallucination! What lightweight middle ground do you suggest?'
              : scenario.id === 'pm-day4-metrics'
                ? 'Good hypothesis—how will we prove it is latency and not accuracy?'
                : scenario.id === 'pm-day5-demo'
                  ? 'Impressive! Quick question: how do we keep AI inference costs low?'
                  : 'Heads up—Friday Beta is tight, and Kevin is worried about latency.',
        reply_zh:
          scenario.id === 'pm-day2-standup'
            ? '很聪明的取舍！但还有个问题——延迟有 6 秒，体验上怎么解？'
            : scenario.id === 'pm-day3-prd'
              ? '幻觉风险说得对！你建议什么轻量的折中方案？'
              : scenario.id === 'pm-day4-metrics'
                ? '假设不错——我们怎么验证是延迟而不是准确率的问题？'
                : scenario.id === 'pm-day5-demo'
                  ? '很棒！追问一句：怎么控制 AI 推理成本不超标？'
                  : '提醒一下——周五发内测很紧，Kevin 很担心延迟问题。',
        step_passed: true,
        ready_to_pay: false,
        keywords: nextStep.keywords,
        hints: nextStep.sampleSentences,
        used_skill_ids: usedLocal,
      };
    }
    return {
      reply_en:
        scenario.id === 'pm-day5-demo'
          ? 'Super sharp AI PM thinking! Ready to claim your Return Offer?'
          : `Totally aligned! Tap "${scenario.actionLabelEn ?? 'SIGN OFF'}" on the desk to lock this in!`,
      reply_zh:
        scenario.id === 'pm-day5-demo'
          ? '非常有专业 AI PM 的思维！准备好领取你的转正推荐信了吗？'
          : `完全对齐！点击桌上的「${scenario.actionLabelZh ?? '确认对齐'}」锁定方案吧！`,
      step_passed: true,
      ready_to_pay: true,
      keywords: curStep.keywords,
      hints: curStep.sampleSentences,
      used_skill_ids: usedLocal,
      item_ordered: scenario.lootNameEn,
      price: 0,
    };
  }

  if (currentStepIndex === 0) {
    return {
      reply_en: `Gotcha!${memNote} Tell me how you'd like it—any special preferences?`,
      reply_zh: `明白！${memNote ? '顺便说小镇消息传得很快，听说你刚才逛了别的店！' : ''}告诉我你有什么具体要求或偏好吗？`,
      step_passed: true,
      ready_to_pay: false,
      keywords: nextStep.keywords,
      hints: nextStep.sampleSentences,
      used_skill_ids: usedLocal,
      item_ordered: matchedItem?.name,
      price: matchedItem?.price,
    };
  }

  if (currentStepIndex === 1) {
    return {
      reply_en:
        scenario.id === 'bakery'
          ? "You got it, totally nut-free and I'll warm it right up! Also we've got a half-off deal on a second pastry today—wanna toss in a cinnamon roll?"
          : scenario.id === 'pharmacy'
            ? 'Quick safety check before I ring it up—any drug allergies, and do you need a non-drowsy formula for work?'
            : "Sure thing! Quick heads up—oat milk is 50 cents extra, and Sunrise Bakery across the street just pulled fresh croissants out. Just the coffee today?",
      reply_zh:
        scenario.id === 'bakery'
          ? '没问题，完全不含坚果我这就帮你加热！另外今天第二件点心半价，要不要顺便加个肉桂卷？'
          : scenario.id === 'pharmacy'
            ? '结账前例行确认下——你有药物过敏吗？下午上班需要不犯困的配方吗？'
            : '没问题！提醒下燕麦奶加 5 毛，顺便说对面晨光面包房刚出炉了可颂。今天先只要咖啡吗？',
      step_passed: true,
      ready_to_pay: false,
      keywords: nextStep.keywords,
      hints: nextStep.sampleSentences,
      used_skill_ids: usedLocal,
      item_ordered: matchedItem?.name,
      price: matchedItem?.price,
    };
  }

  return {
    reply_en: `All set! That'll be $${(matchedItem?.price ?? 4.5).toFixed(2)}. Just tap to pay whenever you're ready!`,
    reply_zh: `都弄好啦！一共 $${(matchedItem?.price ?? 4.5).toFixed(2)}，准备好直接轻触付款就行！`,
    step_passed: true,
    ready_to_pay: true,
    keywords: nextStep.keywords,
    hints: nextStep.sampleSentences,
    used_skill_ids: usedLocal,
    item_ordered: matchedItem?.name,
    price: matchedItem?.price,
  };
}

/**
 * V0.3 核心对话请求：
 * - 注入「小镇居民共享记忆（townMemoryFacts）」
 * - 注入「3D 柜台指物上下文（pointedProp）」
 * - 语义识别本局「3 张技能牌（targetSkills）」核销
 * - 4 步任务主线 + 隐性重述 + 卡壳善意接茬
 */
export async function sendNpcTurn(params: {
  config: ApiConfig;
  scenario: NpcScenario;
  history: ChatMessage[];
  currentStepIndex: number;
  userText: string;
  hesitatedMidSentence?: boolean;
  pointedProp?: CounterProp | null;
  townMemoryFacts?: TownMemoryFact[];
}): Promise<{ response: AiTurnResponse; isDemo: boolean }> {
  const {
    config,
    scenario,
    history,
    currentStepIndex,
    userText,
    hesitatedMidSentence = false,
    pointedProp = null,
    townMemoryFacts = [],
  } = params;

  if (!config.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 360));
    if (hesitatedMidSentence) {
      const curStep =
        scenario.steps[Math.min(currentStepIndex, scenario.steps.length - 1)];
      const firstItem = scenario.menu[0]?.name.toLowerCase() ?? 'our special';
      const secondItem = scenario.menu[1]?.name.toLowerCase() ?? 'something else';
      return {
        response: {
          reply_en:
            config.difficulty === 'lv1'
              ? `No rush! ${firstItem} or ${secondItem}?`
              : `Take your time! Were you thinking of the ${firstItem}, or maybe the ${secondItem}?`,
          reply_zh: `不着急！想要 ${scenario.menu[0]?.zh ?? '第一个'}，还是 ${scenario.menu[1]?.zh ?? '其他的'}？`,
          step_passed: false,
          ready_to_pay: false,
          keywords: curStep.keywords,
          hints: curStep.sampleSentences,
          used_skill_ids: [],
        },
        isDemo: true,
      };
    }
    if (config.difficulty === 'lv1' && !pointedProp && scenario.campaignId !== 'pm_office') {
      const nextStep =
        scenario.steps[Math.min(currentStepIndex + 1, scenario.steps.length - 1)];
      const usedLocal = detectLocalUsedSkills(scenario, userText);
      const item = scenario.menu[0];
      if (currentStepIndex === 0) {
        const replyEn =
          scenario.id === 'coffee'
            ? 'Great! Regular milk or oat milk? For here or to go?'
            : scenario.id === 'bakery'
              ? 'Fresh and nut-free! Want me to warm it up?'
              : 'Got it! Do you need non-drowsy medicine?';
        return {
          response: {
            reply_en: replyEn,
            reply_zh:
              scenario.id === 'coffee'
                ? '太好了！普通奶还是燕麦奶？堂食还是带走？'
                : scenario.id === 'bakery'
                  ? '刚出炉的，不含坚果！需要帮你加热吗？'
                  : '明白了！你需要不犯困的药吗？',
            step_passed: true,
            ready_to_pay: false,
            keywords: nextStep.keywords,
            hints: nextStep.sampleSentences,
            used_skill_ids: usedLocal,
            item_ordered: item?.name,
            price: item?.price,
            ...inferPerformanceFallback({
              scenario,
              replyEn,
              usedSkillCount: usedLocal.length,
            }),
          },
          isDemo: true,
        };
      }
      if (currentStepIndex === 1) {
        const replyEn =
          scenario.id === 'coffee'
            ? 'Sure! Oat milk is 50 cents extra. Is that okay?'
            : scenario.id === 'bakery'
              ? 'Sure! Second pastry is half off. Want one more?'
              : 'Great! Any drug allergies? Yes or no?';
        return {
          response: {
            reply_en: replyEn,
            reply_zh:
              scenario.id === 'coffee'
                ? '好的！燕麦奶加 5 毛钱，可以吗？'
                : scenario.id === 'bakery'
                  ? '没问题！第二件半价，要再来一个吗？'
                  : '好的！有任何药物过敏吗？有还是没有？',
            step_passed: true,
            ready_to_pay: false,
            keywords: nextStep.keywords,
            hints: nextStep.sampleSentences,
            used_skill_ids: usedLocal,
            item_ordered: item?.name,
            price: item?.price,
            ...inferPerformanceFallback({
              scenario,
              replyEn,
              rawAction: scenario.id === 'bakery' ? 'warm_oven' : 'hold_item',
              rawProp:
                scenario.id === 'coffee'
                  ? 'oat_milk'
                  : scenario.id === 'bakery'
                    ? 'croissant'
                    : 'lozenge_box',
              usedSkillCount: usedLocal.length,
            }),
          },
          isDemo: true,
        };
      }
      const finalReplyEn = `All set! That is $${(item?.price ?? 4.5).toFixed(2)}. Ready to tap to pay?`;
      return {
        response: {
          reply_en: finalReplyEn,
          reply_zh: `都好啦！一共 $${(item?.price ?? 4.5).toFixed(2)}，准备好刷卡了吗？`,
          step_passed: true,
          ready_to_pay: true,
          keywords: nextStep.keywords,
          hints: nextStep.sampleSentences,
          used_skill_ids: usedLocal,
          item_ordered: item?.name,
          price: item?.price,
          ...inferPerformanceFallback({
            scenario,
            replyEn: finalReplyEn,
            readyToPay: true,
            usedSkillCount: usedLocal.length,
          }),
        },
        isDemo: true,
      };
    }
    const demoRes = buildDemoStepResponse(
      scenario,
      currentStepIndex,
      userText,
      pointedProp,
      townMemoryFacts
    );
    return {
      response: {
        ...demoRes,
        ...inferPerformanceFallback({
          scenario,
          replyEn: demoRes.reply_en,
          pointedProp,
          readyToPay: demoRes.ready_to_pay,
          usedSkillCount: demoRes.used_skill_ids?.length ?? 0,
        }),
      },
      isDemo: true,
    };
  }

  const clampedIdx = Math.min(currentStepIndex, scenario.steps.length - 1);
  const currentStep = scenario.steps[clampedIdx];
  const nextStep =
    scenario.steps[Math.min(clampedIdx + 1, scenario.steps.length - 1)];
  const isNearFinal = clampedIdx >= scenario.steps.length - 2;

  const memoryBlock =
    townMemoryFacts.length > 0
      ? `\n### SHARED TOWN MEMORY (What town residents remember about this player from earlier visits):\n${townMemoryFacts
          .slice(0, 6)
          .map((f) => `- [${f.sourceShopZh}] ${f.text}`)
          .join('\n')}\n(If natural and relevant, briefly weave ONE subtle nod to what another resident mentioned—do NOT force it on every turn!)\n`
      : '';

  const skillListBlock = scenario.targetSkills
    .map((s) => `- id "${s.id}": "${s.phrase}" (${s.zh})`)
    .join('\n');

  const difficultySpeakingRule =
    config.difficulty === 'lv1'
      ? `### LISTENING & SPEAKING LEVEL = LV.1 (SUPER SIMPLE BEGINNER ENGLISH - CRITICAL!):
- Use ONLY very simple, everyday elementary English words (top 600 words: slow, fast, wrong, cut, save, cost, button, team, later).
- NEVER use hard jargon or long words (NO "latency", "hallucinate", "guardrail", "hypothesis", "inference", "stakeholder", "margin", "scope down").
- Keep your ENTIRE reply ULTRA-SHORT: MAX 10-12 words total!
- End with an easy 2-choice or Yes/No question (e.g., "Cut calendar for Friday?", "Show loading steps?", "Use a cheaper model?").`
      : config.difficulty === 'lv2'
        ? `### LISTENING & SPEAKING LEVEL = LV.2 (CLEAR INTERMEDIATE):
- Speak clear everyday English (12-18 words, 1-2 short sentences). Include at most 1 workplace phrase per turn.`
        : `### LISTENING & SPEAKING LEVEL = LV.3 (REAL-WORLD NATIVE):
- Speak like a natural colleague/local with authentic contractions and domain phrasing (15-26 words, 1-2 punchy sentences).`;

  const systemPrompt = `${scenario.npcPersonaPrompt}
${memoryBlock}
${difficultySpeakingRule}

### ROLEPLAY RULES (CRITICAL):
1. STAY 100% IN CHARACTER. NEVER act like a teacher or correct grammar during the conversation.
2. IMPLICIT RECAST: If the player makes an error, respond warmly and naturally model the native phrasing in your reply.
3. ASR TOLERANCE: The player is speaking via speech recognition with possible accent typos. Infer their intent gracefully.
4. ANTI-AI CLICHÉ: NEVER say "Certainly!", "That's a great choice!", "I'd be happy to help!".

### TARGET SKILL CARDS (Detect if the player used any of these expressions or close natural equivalents in THIS turn):
${skillListBlock}

### 4-STEP QUEST PROGRESS:
- Current Step (${clampedIdx + 1}/${scenario.steps.length}): "${currentStep.titleZh}" — Goal: ${currentStep.goalEn}
- Next Step: "${nextStep.titleZh}" — Goal: ${nextStep.goalEn}
- Set "step_passed": true if the player reasonably addressed the Current Step's goal.
- ${
    isNearFinal
      ? 'If Step 3 is completed (or on Step 4), confirm item & price (if applicable) and set "ready_to_pay": true.'
      : 'Keep "ready_to_pay": false until Step 3 is completed.'
  }

### 3D STAGE DIRECTION (Choose an expressive 3D animation + prop to hold up when relevant!):
- Available props for this shop: ${
    scenario.counterProps.length > 0
      ? scenario.counterProps.map((p) => `"${p.visualType}" (${p.nameEn})`).join(', ')
      : '"none"'
  }
- "npc_action": "wave" | "hold_item" | "warm_oven" | "hand_over" | "jump_happy" | "think"
- "show_prop": one of the available prop keys above when mentioning/showing/warming/handing an item, otherwise "none"
- "npc_mood": "happy" | "love" | "thinking" | "impressed" | "neutral"

### OUTPUT FORMAT (Valid JSON ONLY):
{
  "reply_en": "short natural spoken English reply",
  "reply_zh": "natural Chinese translation of reply_en",
  "step_passed": true or false,
  "ready_to_pay": true or false,
  "used_skill_ids": ["matching skill id(s) used by player in this turn, or empty array"],
  "keywords": ["2-3 useful English keywords for the player's NEXT reply"],
  "hints": ["2 short natural sample replies for Lv.1 beginners"],
  "npc_action": "hold_item",
  "show_prop": "croissant",
  "npc_mood": "happy",
  "item_ordered": "optional menu item name",
  "price": 4.50
}`;

  const pointedPrefix = pointedProp
    ? `[PLAYER POINTED AT 3D COUNTER ITEM: "${pointedProp.nameEn}" (${pointedProp.nameZh}${pointedProp.price ? `, $${pointedProp.price.toFixed(2)}` : ''})] `
    : '';

  const userPayload = hesitatedMidSentence
    ? `${pointedPrefix}[PLAYER PAUSED MID-SENTENCE SEARCHING FOR WORDS]: "${userText}..."\n(Act like a warm real-life resident: gently help finish their thought or offer 1-2 concrete choices. Keep step_passed false unless already fulfilled.)`
    : `${pointedPrefix}${userText}`;

  const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: systemPrompt },
    ...history.map((m) => ({
      role: (m.sender === 'npc' ? 'assistant' : 'user') as 'assistant' | 'user',
      content: m.pointedPropName
        ? `[Pointed at ${m.pointedPropName}] ${m.textEn}`
        : m.textEn,
    })),
    { role: 'user', content: userPayload },
  ];

  const content = await callOpenAiJson({
    config,
    messages,
    maxTokens: 780,
    temperature: 0.7,
  });

  const localMatchedSkills = detectLocalUsedSkills(scenario, userText);

  try {
    const parsed = parseLooseJson<Partial<AiTurnResponse>>(content);
    const fallbackStep = parsed.step_passed ? nextStep : currentStep;
    const llmSkills = Array.isArray(parsed.used_skill_ids)
      ? parsed.used_skill_ids.map(String)
      : [];
    const mergedSkills = Array.from(new Set([...localMatchedSkills, ...llmSkills]));

    const replyEn =
      typeof parsed.reply_en === 'string' && parsed.reply_en.trim()
        ? parsed.reply_en.trim()
        : "Got it! Anything else I can grab for you?";
    const perf = inferPerformanceFallback({
      scenario,
      replyEn,
      pointedProp,
      readyToPay: Boolean(parsed.ready_to_pay),
      hesitated: hesitatedMidSentence,
      usedSkillCount: mergedSkills.length,
      rawAction: parsed.npc_action,
      rawProp: parsed.show_prop,
      rawMood: parsed.npc_mood,
    });

    return {
      response: {
        reply_en: replyEn,
        reply_zh:
          typeof parsed.reply_zh === 'string' && parsed.reply_zh.trim()
            ? parsed.reply_zh.trim()
            : '收到！还需要别的东西吗？',
        step_passed: Boolean(parsed.step_passed),
        ready_to_pay: Boolean(parsed.ready_to_pay),
        used_skill_ids: mergedSkills,
        keywords:
          Array.isArray(parsed.keywords) && parsed.keywords.length > 0
            ? parsed.keywords.slice(0, 3).map(String)
            : fallbackStep.keywords,
        hints:
          Array.isArray(parsed.hints) && parsed.hints.length > 0
            ? parsed.hints.slice(0, 2).map(String)
            : fallbackStep.sampleSentences,
        item_ordered:
          typeof parsed.item_ordered === 'string' ? parsed.item_ordered : undefined,
        price: typeof parsed.price === 'number' ? parsed.price : undefined,
        ...perf,
      },
      isDemo: false,
    };
  } catch {
    const enMatch = content.match(/"reply_en"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    const zhMatch = content.match(/"reply_zh"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    const recoveredEn = enMatch?.[1]
      ? enMatch[1].replace(/\\"/g, '"').trim()
      : content.replace(/```json|```|[{}]/g, '').trim();
    const recoveredZh = zhMatch?.[1]
      ? zhMatch[1].replace(/\\"/g, '"').trim()
      : '';

    const finalEn = recoveredEn || "Sounds good! Anything else you'd like to grab?";
    return {
      response: {
        reply_en: finalEn,
        reply_zh: recoveredZh,
        step_passed: true,
        ready_to_pay: isNearFinal,
        used_skill_ids: localMatchedSkills,
        keywords: nextStep.keywords,
        hints: nextStep.sampleSentences,
        ...inferPerformanceFallback({
          scenario,
          replyEn: finalEn,
          pointedProp,
          readyToPay: isNearFinal,
          hesitated: hesitatedMidSentence,
          usedSkillCount: localMatchedSkills.length,
        }),
      },
      isDemo: false,
    };
  }
}

export async function requestChineseHelp(params: {
  config: ApiConfig;
  scenario: NpcScenario;
  chineseText: string;
}): Promise<ChineseHelpResponse> {
  const { config, scenario, chineseText } = params;
  const cleaned = chineseText.trim();

  if (!config.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 280));
    if (/甜|糖/.test(cleaned)) {
      return {
        survival_en: 'Is it very sweet? Less sugar, please.',
        survival_note: '最简急救句，几个常见词就能把意思传达到。',
        native_en: "Is it on the sweeter side? I'm not big on super sweet stuff.",
        native_note: 'on the sweeter side（偏甜）+ not big on（不太偏好）非常地道。',
      };
    }
    if (/热|加热/.test(cleaned)) {
      return {
        survival_en: 'Can you make it hot, please?',
        survival_note: '用 hot 救急完全听得懂。',
        native_en: 'Could you warm it up for me?',
        native_note: '咖啡馆/面包房加热食物最常用 warm it up。',
      };
    }
    if (/坚果|过敏/.test(cleaned)) {
      return {
        survival_en: 'Does it have nuts? I cannot eat nuts.',
        survival_note: '简单直白，关键安全信息一次讲清。',
        native_en: "Does this have any nuts in it? I've got a nut allergy.",
        native_note: "I've got a nut allergy 是老外说过敏最标准的说法。",
      };
    }
    return {
      survival_en: 'Could you help me with this one, please?',
      survival_note: '（当前为离线演示模式，配置 DeepSeek Key 可实时翻译任意中文想法）',
      native_en: 'Hey, could I grab this one to go?',
      native_note: '点单用 grab / get 比 want 更柔和地道。',
    };
  }

  const content = await callOpenAiJson({
    config,
    maxTokens: 320,
    temperature: 0.4,
    messages: [
      {
        role: 'system',
        content: `You are a concise spoken-English rescue helper inside a 3D town game.
Scene: ${scenario.shopName} (${scenario.shopNameZh}), talking to ${scenario.roleTitle}.
The user typed what they want to say in Chinese. Give TWO spoken English options:
1. "survival_en": ultra-simple, 4-9 basic words any beginner can say immediately.
2. "native_en": natural, idiomatic casual English a native speaker would actually say here.
Return ONLY valid JSON:
{
  "survival_en": "string",
  "survival_note": "1 short Chinese sentence",
  "native_en": "string",
  "native_note": "1 short Chinese sentence"
}`,
      },
      { role: 'user', content: cleaned },
    ],
  });

  const parsed = parseLooseJson<Partial<ChineseHelpResponse>>(content);
  return {
    survival_en: parsed.survival_en?.trim() || 'Could you help me with this?',
    survival_note: parsed.survival_note?.trim() || '简单直白，直接说就能救急。',
    native_en: parsed.native_en?.trim() || 'Hey, would you mind helping me out with this?',
    native_note: parsed.native_note?.trim() || '母语者更自然柔和的表达。',
  };
}

/**
 * 战后口语复盘卡 + 顺手提炼「小镇共享记忆」（零额外接口调用！）
 */
export async function generateDebriefReport(params: {
  config: ApiConfig;
  scenario: NpcScenario;
  history: ChatMessage[];
}): Promise<DebriefReport> {
  const { config, scenario, history } = params;
  const userMsgs = history.filter((m) => m.sender === 'user');
  const wordCount = userMsgs.reduce(
    (sum, m) => sum + m.textEn.trim().split(/\s+/).filter(Boolean).length,
    0
  );

  const defaultMemories =
    scenario.id === 'coffee'
      ? ['帮室友买了燕麦奶澳白，习惯打包带走']
      : scenario.id === 'bakery'
        ? ['对坚果过敏，喜欢吃加热过的刚出炉面包']
        : scenario.id === 'pharmacy'
          ? ['最近有点喉咙痛，下午还要工作，需要不犯困的药']
          : [`刚刚在「${scenario.shopNameZh}」完成了高难度情景挑战`];

  const fallbackReport: DebriefReport = {
    stars: userMsgs.length >= 3 ? 5 : 4,
    summary_zh: `你完成了「${scenario.shopNameZh}」的实战挑战！整场共输出 ${wordCount} 个英文词，而且小镇居民已经记住了你的偏好，下家店也许会主动提起哦。`,
    word_count: wordCount,
    turns_count: userMsgs.length,
    upgrades: [
      {
        you_said: userMsgs[0]?.textEn || 'I want one coffee.',
        native_says:
          scenario.targetSkills[0]?.phrase || 'Could I get a flat white to go, please?',
        why_zh: '用本局核心技能牌的句型开头，地道度瞬间拉满。',
      },
      {
        you_said: userMsgs[userMsgs.length - 1]?.textEn || 'OK, thank you.',
        native_says: "Awesome, I'll tap my card. Have a good one!",
        why_zh: '道别加一句 "Have a good one!" 非常像本地居民。',
      },
    ],
    takeaways: scenario.targetSkills.map((sk) => ({ en: sk.phrase, zh: sk.zh })),
    new_memories: defaultMemories,
    isDemo: !config.apiKey.trim(),
  };

  if (!config.apiKey.trim() || userMsgs.length === 0) {
    await new Promise((r) => setTimeout(r, 350));
    saveToPhrasebook(fallbackReport.takeaways);
    return fallbackReport;
  }

  const transcript = history
    .map((m) => `${m.sender === 'npc' ? scenario.npcName : 'Player'}: ${m.textEn}`)
    .join('\n');

  try {
    const content = await callOpenAiJson({
      config,
      maxTokens: 780,
      temperature: 0.45,
      messages: [
        {
          role: 'system',
          content: `You are an encouraging spoken-English coach creating a post-mission debrief card in Chinese + English.
Review the player's actual lines from the "${scenario.shopName}" (${scenario.shopNameZh}) roleplay.
Rules:
1. Pick ONLY the top 2-3 most valuable Player lines to upgrade ("you_said" MUST quote an actual Player line).
2. Extract 3 high-frequency native chunks ("takeaways").
3. Extract 1-2 short memorable facts about this player ("new_memories", in concise Chinese, e.g. "喜欢喝燕麦奶澳白" or "对坚果过敏，爱吃热可颂") that OTHER NPCs in town can casually remember and mention next time!
Return ONLY valid JSON:
{
  "stars": 4 or 5,
  "summary_zh": "2 short encouraging Chinese sentences",
  "upgrades": [
    { "you_said": "exact player line", "native_says": "natural spoken upgrade", "why_zh": "1 crisp Chinese tip" }
  ],
  "takeaways": [
    { "en": "useful phrase", "zh": "Chinese meaning" }
  ],
  "new_memories": ["short Chinese memory fact about player's preference/story"]
}`,
        },
        { role: 'user', content: transcript },
      ],
    });

    const parsed = parseLooseJson<Partial<DebriefReport>>(content);
    const report: DebriefReport = {
      stars:
        typeof parsed.stars === 'number'
          ? Math.max(1, Math.min(5, Math.round(parsed.stars)))
          : 5,
      summary_zh: parsed.summary_zh?.trim() || fallbackReport.summary_zh,
      word_count: wordCount,
      turns_count: userMsgs.length,
      upgrades:
        Array.isArray(parsed.upgrades) && parsed.upgrades.length > 0
          ? parsed.upgrades.slice(0, 3)
          : fallbackReport.upgrades,
      takeaways:
        Array.isArray(parsed.takeaways) && parsed.takeaways.length > 0
          ? parsed.takeaways.slice(0, 4)
          : fallbackReport.takeaways,
      new_memories:
        Array.isArray(parsed.new_memories) && parsed.new_memories.length > 0
          ? parsed.new_memories.slice(0, 2).map(String)
          : defaultMemories,
      isDemo: false,
    };
    saveToPhrasebook(report.takeaways);
    return report;
  } catch {
    saveToPhrasebook(fallbackReport.takeaways);
    return fallbackReport;
  }
}

/**
 * 「任意门」自定义剧本生成器：
 * 一句话需求 -> 完整生成「委托背景 + 3 张必学技能牌 + 4 步实战主线 + NPC 人设」
 */
export async function generateCustomScenario(params: {
  config: ApiConfig;
  userPrompt: string;
}): Promise<NpcScenario> {
  const { config, userPrompt } = params;
  const cleaned = userPrompt.trim();
  const customId = `custom-${Date.now()}`;

  const buildFallbackCustom = (): NpcScenario => ({
    id: customId,
    orderIndex: 99,
    isCustom: true,
    shopName: 'ANYWHERE STAGE',
    shopNameZh: cleaned.slice(0, 12) || '自定义挑战',
    npcName: 'Alex',
    roleTitle: 'SCENARIO PARTNER',
    roleTitleZh: '情景对手',
    themeColor: '#818cf8',
    accentHex: 0x6366f1,
    position: { x: 0, z: -29.5 },
    teleportPos: { x: 0, z: -23.5, yaw: 0 },
    goalZh: `围绕「${cleaned}」完成 4 步实战沟通并打出 3 张技能牌`,
    brief: {
      senderName: '任意门情景委托',
      senderTag: '现实场景 1:1 预演',
      storyZh: `你的真实挑战：「${cleaned}」。请带着清晰目标和对方交涉，灵活应对第 3 步的突发追问，并达成理想结果！`,
      checklistZh: [
        '简洁开场，说明你的核心来意与背景',
        '用具体细节支撑你的诉求或观点',
        '从容应对对方的追问/异议并敲定下一步',
      ],
    },
    targetSkills: [
      {
        id: `${customId}-sk1`,
        phrase: 'Just to give you some quick context...',
        zh: '先快速同步一下背景……',
        tip: '职场/谈判极佳开场白，显得逻辑清晰专业',
        matchPatterns: ['context', 'background', 'calling about', 'here about'],
      },
      {
        id: `${customId}-sk2`,
        phrase: 'Would it be possible to...?',
        zh: '有没有可能……？',
        tip: '提要求/争取权益时最礼貌且有分寸的句型',
        matchPatterns: ['possible to', 'could we', 'would you be able', 'appreciate if'],
      },
      {
        id: `${customId}-sk3`,
        phrase: 'That sounds fair, let me double-check.',
        zh: '听起来很合理，我再确认一下。',
        tip: '谈判/沟通收尾神句，不卑不亢',
        matchPatterns: ['sounds fair', 'double-check', 'double check', 'makes sense', 'deal'],
      },
    ],
    counterProps: [],
    menu: [{ name: 'Mission Complete', price: 0, zh: '达成目标' }],
    steps: [
      {
        id: 'c1',
        titleZh: '破冰说明来意',
        goalZh: '自然打招呼并简短说明你的核心背景与目的',
        goalEn: 'Greet and clearly state your purpose.',
        keywords: ['quick context', 'here about', 'today'],
        sampleSentences: [
          'Hi there! Just to give you some quick context on why I am here.',
          'Thanks for taking the time to talk with me today.',
        ],
      },
      {
        id: 'c2',
        titleZh: '展开核心诉求',
        goalZh: '给出具体细节、例子或明确提出你的请求',
        goalEn: 'Explain key details or make your main request.',
        keywords: ['specifically', 'possible to', 'main point'],
        sampleSentences: [
          'Specifically, would it be possible to work out a better solution?',
          'The main point I want to highlight is how it impacts results.',
        ],
      },
      {
        id: 'c3',
        titleZh: '应对突发追问',
        goalZh: '从容回应对方抛出的质疑、限制或刁钻追问',
        goalEn: 'Handle a realistic pushback or follow-up question.',
        keywords: ['good point', 'on my side', 'compromise'],
        sampleSentences: [
          'I totally get your concern—from my side, here is what I can share.',
          'That makes sense. Could we meet halfway on this?',
        ],
      },
      {
        id: 'c4',
        titleZh: '敲定结论收尾',
        goalZh: '确认最终方案或下一步行动，礼貌结束对话',
        goalEn: 'Confirm the final outcome and wrap up politely.',
        keywords: ['sounds fair', 'next step', 'appreciate it'],
        sampleSentences: [
          'That sounds fair! Really appreciate your help on this.',
          'Great, let us go with that. Thanks so much!',
        ],
      },
    ],
    openingEn: `Hi! Good to see you. So tell me—what's on your mind today?`,
    openingZh: '你好！很高兴见到你。说说看，今天主要是为了什么事？',
    npcPersonaPrompt: `You are Alex, a realistic counterpart for this custom English roleplay scenario requested by the learner: "${cleaned}".
Stay 100% in character. In Step 3, introduce ONE realistic, polite pushback or tricky follow-up question relevant to "${cleaned}" so the learner gets real practice.`,
  });

  if (!config.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 450));
    return buildFallbackCustom();
  }

  const content = await callOpenAiJson({
    config,
    maxTokens: 1200,
    temperature: 0.7,
    messages: [
      {
        role: 'system',
        content: `You are a game level designer for "Lingo Town", a 3D English speaking practice game.
Based on the user's Chinese request, generate a complete, realistic, engaging English roleplay scenario!
Return ONLY valid JSON with this EXACT structure:
{
  "shopName": "SHORT ENGLISH VENUE NAME (e.g. TECH INTERVIEW / NYC LANDLORD)",
  "shopNameZh": "简短中文场景名 (4-10字)",
  "npcName": "First name (e.g. Sarah)",
  "roleTitle": "ENGLISH ROLE TITLE",
  "roleTitleZh": "中文角色身份 (如 面试官 / 房东 / 酒店前台)",
  "brief": {
    "senderName": "委托来源 (如 面试日程提醒 / 租房备忘)",
    "senderTag": "简短副标签",
    "storyZh": "2句有代入感的中文背景与具体约束条件，让玩家立刻知道自己要争取什么",
    "checklistZh": ["具体沟通目标1", "具体沟通目标2", "具体沟通目标3"]
  },
  "targetSkills": [
    {
      "id": "sk1",
      "phrase": "1 highly useful idiomatic English chunk/sentence for this scene",
      "zh": "中文释义",
      "tip": "1句中文地道用法点拨",
      "matchPatterns": ["2-3 short lowercase keyword substrings to detect usage"]
    },
    { "id": "sk2", "phrase": "...", "zh": "...", "tip": "...", "matchPatterns": ["..."] },
    { "id": "sk3", "phrase": "...", "zh": "...", "tip": "...", "matchPatterns": ["..."] }
  ],
  "steps": [
    {
      "id": "s1",
      "titleZh": "4字步骤名",
      "goalZh": "这一步玩家要说什么（中文）",
      "goalEn": "Short English goal",
      "keywords": ["kw1", "kw2", "kw3"],
      "sampleSentences": ["Sample reply 1", "Sample reply 2"]
    },
    { "id": "s2", "titleZh": "...", "goalZh": "...", "goalEn": "...", "keywords": ["..."], "sampleSentences": ["...", "..."] },
    { "id": "s3", "titleZh": "应对小插曲", "goalZh": "...", "goalEn": "...", "keywords": ["..."], "sampleSentences": ["...", "..."] },
    { "id": "s4", "titleZh": "达成收尾", "goalZh": "...", "goalEn": "...", "keywords": ["..."], "sampleSentences": ["...", "..."] }
  ],
  "openingEn": "Natural 1-2 sentence English opening from the NPC",
  "openingZh": "openingEn 的自然中文翻译",
  "npcPersonaPrompt": "Concise English persona prompt for the NPC including a realistic Step 3 pushback/twist."
}`,
      },
      { role: 'user', content: cleaned },
    ],
  });

  try {
    const parsed = parseLooseJson<Partial<NpcScenario>>(content);
    const fb = buildFallbackCustom();
    const steps =
      Array.isArray(parsed.steps) && parsed.steps.length === 4
        ? parsed.steps
        : fb.steps;
    const skills =
      Array.isArray(parsed.targetSkills) && parsed.targetSkills.length >= 2
        ? parsed.targetSkills.slice(0, 3).map((s, idx) => ({
            id: `${customId}-sk${idx + 1}`,
            phrase: s.phrase || fb.targetSkills[idx].phrase,
            zh: s.zh || fb.targetSkills[idx].zh,
            tip: s.tip || fb.targetSkills[idx].tip,
            matchPatterns:
              Array.isArray(s.matchPatterns) && s.matchPatterns.length > 0
                ? s.matchPatterns
                : [s.phrase?.toLowerCase().split(' ').slice(0, 2).join(' ') || ''],
          }))
        : fb.targetSkills;

    return {
      ...fb,
      shopName: parsed.shopName?.trim() || fb.shopName,
      shopNameZh: parsed.shopNameZh?.trim() || fb.shopNameZh,
      npcName: parsed.npcName?.trim() || fb.npcName,
      roleTitle: parsed.roleTitle?.trim() || fb.roleTitle,
      roleTitleZh: parsed.roleTitleZh?.trim() || fb.roleTitleZh,
      brief: parsed.brief?.storyZh ? parsed.brief : fb.brief,
      targetSkills: skills,
      steps,
      openingEn: parsed.openingEn?.trim() || fb.openingEn,
      openingZh: parsed.openingZh?.trim() || fb.openingZh,
      npcPersonaPrompt: parsed.npcPersonaPrompt?.trim() || fb.npcPersonaPrompt,
    };
  } catch {
    return buildFallbackCustom();
  }
}
