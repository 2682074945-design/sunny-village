import { ApiConfig, DifficultyLevel, NpcScenario, ProviderPresetId } from '../types';

export interface ProviderPreset {
  id: ProviderPresetId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  keyHint: string;
  docUrl: string;
}

export interface DifficultyMeta {
  id: DifficultyLevel;
  shortLabel: string;
  label: string;
  desc: string;
  defaultSpeechRate: number;
}

export const DIFFICULTY_LEVELS: DifficultyMeta[] = [
  {
    id: 'lv1',
    shortLabel: 'Lv.1 破冰',
    label: 'Lv.1 轻松破冰（慢速短句+二选一）',
    desc: 'NPC 只说 8 词以内慢速短句、多抛二选一，支持回声带读、无倒计时压迫',
    defaultSpeechRate: 0.82,
  },
  {
    id: 'lv2',
    shortLabel: 'Lv.2 进阶',
    label: 'Lv.2 关键词搭桥',
    desc: '日常 12~16 词短句，默认延迟揭晓字幕，仅给关键词自己组句',
    defaultSpeechRate: 0.95,
  },
  {
    id: 'lv3',
    shortLabel: 'Lv.3 实战',
    label: 'Lv.3 全盲实战',
    desc: '地道海外语速与俚语，全盲听挑战',
    defaultSpeechRate: 1.06,
  },
];

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek 官方（推荐·性价比最高）',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    keyHint: 'sk-xxxxxxxxxxxxxxxx',
    docUrl: 'https://platform.deepseek.com/api_keys',
  },
  {
    id: 'siliconflow',
    label: '硅基流动 SiliconFlow（国内直连）',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
    keyHint: 'sk-xxxxxxxxxxxxxxxx',
    docUrl: 'https://cloud.siliconflow.cn/',
  },
  {
    id: 'qwen',
    label: '阿里通义千问 DashScope',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    keyHint: 'sk-xxxxxxxxxxxxxxxx',
    docUrl: 'https://bailian.console.aliyun.com/',
  },
  {
    id: 'doubao',
    label: '火山引擎豆包 Ark',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    defaultModel: 'doubao-1-5-pro-32k-250115',
    keyHint: '填写你的 Ark API Key',
    docUrl: 'https://console.volcengine.com/ark',
  },
  {
    id: 'openai',
    label: 'OpenAI / 兼容中转站',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    keyHint: 'sk-xxxxxxxxxxxxxxxx',
    docUrl: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'custom',
    label: '自定义 OpenAI 兼容接口',
    baseUrl: '',
    defaultModel: '',
    keyHint: '填写你的 API Key',
    docUrl: '',
  },
];

export const DEFAULT_API_CONFIG: ApiConfig = {
  preset: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  speechRate: 0.85,
  autoSpeak: true,
  difficulty: 'lv1',
  learningStage: 1,
  handsFreeVoice: true,
  delayedSubtitles: true,
};

export const SCENARIOS: NpcScenario[] = [
  {
    id: 'coffee',
    orderIndex: 1,
    nextScenarioId: 'bakery',
    nextHintZh: 'Leo 说对面「晨光面包房」刚出炉了可颂，顺路去看看吧！',
    shopName: 'SUNDAY HOUSE',
    shopNameZh: '周日咖啡馆',
    npcName: 'Leo',
    roleTitle: 'SUNDAY HOUSE BARISTA',
    roleTitleZh: '咖啡师',
    themeColor: '#10b981',
    accentHex: 0x0f766e,
    position: { x: -8.2, z: -6 },
    teleportPos: { x: -4.2, z: -6, yaw: Math.PI / 2 },
    goalZh: '完成室友委托的点咖啡任务，打出 3 张技能牌点亮周日咖啡馆',
    brief: {
      senderName: '室友 Alex',
      senderTag: '小镇消息委托 · 10分钟后开会',
      storyZh:
        '“救命！我 10 分钟后要开晨会来不及下楼了，帮我去周日咖啡馆带一杯澳白（Flat white）吧！我乳糖不耐，一定要换燕麦奶，而且必须打包带走！”',
      checklistZh: [
        '点一杯澳白（Flat white）或冰拿铁',
        '说明要换燕麦奶（oat milk）且打包带走（to go）',
        '回应店员的小提醒并刷卡买单（tap my card）',
      ],
    },
    targetSkills: [
      {
        id: 'coffee-get',
        phrase: 'Could I get a flat white?',
        zh: '我能点一杯澳白吗？',
        tip: '用 Could I get 代替 I want，地道又自然',
        matchPatterns: ['could i get', 'can i get', 'flat white', 'iced latte', 'long black'],
      },
      {
        id: 'coffee-oat',
        phrase: 'with oat milk, to go',
        zh: '换燕麦奶，打包带走',
        tip: 'with + 奶类 + to go，一句话搞定两项定制',
        matchPatterns: ['oat milk', 'to go', 'take away', 'takeaway'],
      },
      {
        id: 'coffee-pay',
        phrase: 'Can I tap my card?',
        zh: '我可以刷卡/碰一碰付款吗？',
        tip: '海外咖啡馆最常用的闪付口语',
        matchPatterns: ['tap my card', 'by card', 'pay by card', 'tap to pay', 'how much'],
      },
    ],
    counterProps: [
      {
        id: 'prop-flat-white',
        scenarioId: 'coffee',
        nameEn: 'Flat White',
        nameZh: '澳白咖啡',
        price: 4.5,
        sampleAskEn: 'Could I get this flat white, please?',
        visualType: 'cup',
        offsetZ: -0.9,
      },
      {
        id: 'prop-oat-milk',
        scenarioId: 'coffee',
        nameEn: 'Oat Milk',
        nameZh: '燕麦奶',
        price: 0.5,
        sampleAskEn: 'Can you switch the milk to oat milk?',
        visualType: 'oat_milk',
        offsetZ: 0.0,
      },
      {
        id: 'prop-iced-latte',
        scenarioId: 'coffee',
        nameEn: 'Iced Latte',
        nameZh: '冰拿铁',
        price: 5.0,
        sampleAskEn: 'Is this iced latte very sweet?',
        visualType: 'iced_cup',
        offsetZ: 0.9,
      },
    ],
    menu: [
      { name: 'Flat white', price: 4.5, zh: '澳白咖啡' },
      { name: 'Long black', price: 4.0, zh: '美式黑咖' },
      { name: 'Iced latte', price: 5.0, zh: '冰拿铁' },
    ],
    steps: [
      {
        id: 'greet',
        titleZh: '开口点单',
        goalZh: '和 Leo 打招呼，点室友要的澳白（Flat white）',
        goalEn: 'Greet Leo and order a coffee.',
        keywords: ['Could I get', 'flat white', 'please'],
        sampleSentences: [
          'Hey Leo! Could I get a flat white, please?',
          "Morning! Can I get a flat white for my roommate?",
        ],
      },
      {
        id: 'customize',
        titleZh: '换奶打包',
        goalZh: '说明要换燕麦奶（oat milk），而且要打包带走（to go）',
        goalEn: 'Ask for oat milk and specify to go.',
        keywords: ['oat milk', 'to go', 'please'],
        sampleSentences: [
          'Could you make it with oat milk, to go please?',
          "Oat milk please, and I'll take it to go.",
        ],
      },
      {
        id: 'twist',
        titleZh: '应对小插曲',
        goalZh: '回应 Leo 关于燕麦奶加 $0.50 或推荐对面面包房的闲聊',
        goalEn: "Respond naturally to Leo's oat-milk upcharge or bakery tip.",
        keywords: ['No problem', 'Sounds great', 'just the coffee'],
        sampleSentences: [
          'No problem, 50 cents extra is totally fine!',
          "Ooh, I'll check out the bakery next. Just the coffee for now!",
        ],
      },
      {
        id: 'pay',
        titleZh: '刷卡道别',
        goalZh: '问清价格或说 Can I tap my card，点击 TAP TO PAY 付款',
        goalEn: 'Confirm payment and say thanks.',
        keywords: ['How much', 'tap my card', 'Thanks'],
        sampleSentences: [
          'How much is that? Can I tap my card?',
          'Awesome, let me tap my card. Thanks Leo!',
        ],
      },
    ],
    openingEn: "Hey! Welcome to Sunday House. Need a caffeine fix this morning?",
    openingZh: '嗨！欢迎来到周日咖啡馆。今早需要来点咖啡提提神吗？',
    openingEnSimple: 'Hi! Welcome! Flat white or iced latte today?',
    openingZhSimple: '嗨！欢迎！今天喝澳白还是冰拿铁？',
    npcPersonaPrompt: `You are Leo, a warm, relaxed Australian-style barista at "SUNDAY HOUSE" coffee shop.
Menu: Flat white ($4.50), Long black ($4.00), Iced latte ($5.00). Oat milk is +$0.50.
Story twist for Step 3: Mention oat milk is an extra 50 cents and casually tell them Mia at Sunrise Bakery across the street just pulled fresh croissants out of the oven.`,
  },
  {
    id: 'bakery',
    orderIndex: 2,
    nextScenarioId: 'pharmacy',
    nextHintZh: '买完面包感觉喉咙有点干，去前面的「街角药房」看看吧！',
    shopName: 'SUNRISE BAKERY',
    shopNameZh: '晨光面包房',
    npcName: 'Mia',
    roleTitle: 'SUNRISE BAKER',
    roleTitleZh: '面包师',
    themeColor: '#f59e0b',
    accentHex: 0xd97706,
    position: { x: 8.2, z: -13 },
    teleportPos: { x: 4.2, z: -13, yaw: -Math.PI / 2 },
    goalZh: '带着明确饮食要求买早餐，打出 3 张技能牌点亮晨光面包房',
    brief: {
      senderName: '你的早餐便签',
      senderTag: '个人饮食约束 · 坚果过敏',
      storyZh:
        '“刚买完咖啡肚子饿了！想挑一个刚出炉的热面包当早餐。注意：你对坚果过敏，一定要问清楚有没有坚果，并且请店员帮你加热一下！”',
      checklistZh: [
        '问店员今天什么面包刚出炉（fresh out of the oven）',
        '选定面包，确认不含坚果（any nuts）并请店员加热（warm it up）',
        '礼貌应对店员的加购推销（I\'m good, thanks）并买单',
      ],
    },
    targetSkills: [
      {
        id: 'bakery-fresh',
        phrase: "What's fresh out of the oven?",
        zh: '有什么刚出炉的吗？',
        tip: '进面包房开口神句，一听就很内行',
        matchPatterns: ['fresh out', 'out of the oven', 'recommend', 'what is fresh', "what's fresh"],
      },
      {
        id: 'bakery-warm',
        phrase: 'Could you warm it up?',
        zh: '能帮我加热一下吗？',
        tip: '国外买可颂/三明治超高频实用句',
        matchPatterns: ['warm it up', 'warm up', 'heat it up', 'nuts', 'allergic'],
      },
      {
        id: 'bakery-decline',
        phrase: "I'm good with just one, thanks!",
        zh: '只要这一个就够啦，谢谢！',
        tip: '礼貌拒绝店员推销，比 No I don\'t want 舒服得多',
        matchPatterns: ["i'm good", 'im good', 'just one', 'switch to', 'that will be all', "that's all"],
      },
    ],
    counterProps: [
      {
        id: 'prop-croissant',
        scenarioId: 'bakery',
        nameEn: 'Butter Croissant',
        nameZh: '黄油可颂',
        price: 3.5,
        sampleAskEn: 'Could you warm up this butter croissant for me?',
        visualType: 'croissant',
        offsetZ: -0.9,
      },
      {
        id: 'prop-cinnamon',
        scenarioId: 'bakery',
        nameEn: 'Cinnamon Roll',
        nameZh: '肉桂卷',
        price: 4.2,
        sampleAskEn: 'Does this cinnamon roll have any nuts in it?',
        visualType: 'cinnamon_roll',
        offsetZ: 0.0,
      },
      {
        id: 'prop-sourdough',
        scenarioId: 'bakery',
        nameEn: 'Sourdough Loaf',
        nameZh: '酸种面包',
        price: 6.0,
        sampleAskEn: 'Can you slice this sourdough loaf for me?',
        visualType: 'bread_loaf',
        offsetZ: 0.9,
      },
    ],
    menu: [
      { name: 'Butter croissant', price: 3.5, zh: '黄油可颂' },
      { name: 'Cinnamon roll', price: 4.2, zh: '肉桂卷' },
      { name: 'Sourdough loaf', price: 6.0, zh: '酸种面包' },
    ],
    steps: [
      {
        id: 'ask_fresh',
        titleZh: '询问刚出炉',
        goalZh: '和 Mia 打招呼，问问有什么刚出炉（fresh out of the oven）的面包',
        goalEn: 'Greet Mia and ask what just came out fresh.',
        keywords: ['fresh out of the oven', 'recommend', 'morning'],
        sampleSentences: [
          "Morning Mia! What's fresh out of the oven?",
          'Everything smells great! What do you recommend?',
        ],
      },
      {
        id: 'order_detail',
        titleZh: '问坚果并加热',
        goalZh: '选定一款面包，问不含坚果（any nuts）并请她加热（warm it up）',
        goalEn: 'Pick a pastry, check for nuts or ask to warm it up.',
        keywords: ['any nuts', 'warm it up', 'croissant'],
        sampleSentences: [
          'Does the butter croissant have any nuts? Could you warm it up?',
          "I'll take a cinnamon roll—could you warm it up for me?",
        ],
      },
      {
        id: 'twist',
        titleZh: '礼貌应对推销',
        goalZh: '回应 Mia 的第二件半价推销（如说 I\'m good with just one, thanks!）',
        goalEn: "Handle Mia's half-off second pastry upsell.",
        keywords: ["I'm good", 'just one', 'sounds great'],
        sampleSentences: [
          "I'm good with just one, thanks!",
          "Ooh half off? Sure, toss in a cinnamon roll too!",
        ],
      },
      {
        id: 'pay',
        titleZh: '结账道别',
        goalZh: '确认价格并点击 TAP TO PAY 付款，和 Mia 道别',
        goalEn: 'Confirm the price, tap to pay, and say goodbye.',
        keywords: ['total', 'tap to pay', 'Have a good one'],
        sampleSentences: [
          "What's my total? I'll tap to pay.",
          'Great, paying right now. Have a good one!',
        ],
      },
    ],
    openingEn: "Morning! You're right on time—the bakery smells crazy good right now. Looking for breakfast?",
    openingZh: '早安！你来得正是时候——店里现在香极了。来找点早餐吗？',
    openingEnSimple: 'Hi! Welcome in! Croissant or cinnamon roll today?',
    openingZhSimple: '嗨！欢迎光临！今天想吃可颂还是肉桂卷？',
    npcPersonaPrompt: `You are Mia, a cheerful neighborhood baker at "SUNRISE BAKERY".
Menu: Butter croissant ($3.50, nut-free), Cinnamon roll ($4.20, nut-free, slightly sweet), Sourdough loaf ($6.00, nut-free).
Story twist for Step 3: Casually mention you have a "second pastry half off" deal today and ask if they want to add an extra cinnamon roll.`,
  },
  {
    id: 'pharmacy',
    orderIndex: 3,
    nextHintZh: '🎉 你已点亮整条 Lingo Town 商业街的全部店铺！可以试试广场尽头的「任意门」定制你的真实场景！',
    shopName: 'GREEN PHARMACY',
    shopNameZh: '街角药房',
    npcName: 'Dr. Sam',
    roleTitle: 'TOWN PHARMACIST',
    roleTitleZh: '药剂师',
    themeColor: '#38bdf8',
    accentHex: 0x0284c7,
    position: { x: -8.2, z: -22 },
    teleportPos: { x: -4.2, z: -22, yaw: Math.PI / 2 },
    goalZh: '清晰表达症状与不犯困需求，打出 3 张技能牌点亮街角药房',
    brief: {
      senderName: '你的健康备忘',
      senderTag: '出国高频刚需 · 下午还要工作',
      storyZh:
        '“昨天吹了风，今天喉咙有点痛还有点低热感。但你下午还要工作开会，绝对不能吃会让人犯困的药，需要买一盒非处方（over-the-counter）且不犯困（non-drowsy）的药！”',
      checklistZh: [
        '描述症状：喉咙痛（sore throat）或轻微头疼（mild headache）',
        '询问非处方药（over-the-counter）以及服用频率',
        '说明没有过敏史，且需要不犯困（non-drowsy）配方',
      ],
    },
    targetSkills: [
      {
        id: 'pharm-symptom',
        phrase: 'I have a bit of a sore throat.',
        zh: '我有点喉咙痛。',
        tip: 'a bit of 让语气柔和自然，老外看病最常说',
        matchPatterns: ['sore throat', 'headache', 'under the weather', 'feeling sick'],
      },
      {
        id: 'pharm-otc',
        phrase: 'anything over-the-counter',
        zh: '有什么非处方药吗？',
        tip: '海外买药必会核心词：OTC = over-the-counter',
        matchPatterns: ['over-the-counter', 'over the counter', 'recommend', 'how often'],
      },
      {
        id: 'pharm-nondrowsy',
        phrase: 'non-drowsy, no allergies',
        zh: '不犯困配方，没有过敏',
        tip: '出国买感冒/止痛药救命词：non-drowsy（不嗜睡）',
        matchPatterns: ['non-drowsy', 'non drowsy', 'sleepy', 'no allergies', 'not allergic'],
      },
    ],
    counterProps: [
      {
        id: 'prop-lozenges',
        scenarioId: 'pharmacy',
        nameEn: 'Throat Lozenges',
        nameZh: '润喉含片',
        price: 5.5,
        sampleAskEn: 'How often should I take these throat lozenges?',
        visualType: 'lozenge_box',
        offsetZ: -0.9,
      },
      {
        id: 'prop-pain',
        scenarioId: 'pharmacy',
        nameEn: 'Pain Reliever',
        nameZh: '非处方止痛药',
        price: 6.5,
        sampleAskEn: 'Is this pain reliever non-drowsy?',
        visualType: 'pill_bottle',
        offsetZ: 0.0,
      },
      {
        id: 'prop-vitc',
        scenarioId: 'pharmacy',
        nameEn: 'Vitamin C Pack',
        nameZh: '维C冲剂',
        price: 7.0,
        sampleAskEn: 'Would this Vitamin C pack help me recover faster?',
        visualType: 'vit_c',
        offsetZ: 0.9,
      },
    ],
    menu: [
      { name: 'Throat lozenges', price: 5.5, zh: '润喉含片' },
      { name: 'Pain reliever', price: 6.5, zh: '止痛药' },
      { name: 'Vitamin C pack', price: 7.0, zh: '维C冲剂' },
    ],
    steps: [
      {
        id: 'symptom',
        titleZh: '描述症状',
        goalZh: '告诉药剂师你有点喉咙痛（sore throat）或轻微头疼',
        goalEn: 'Describe your mild symptom clearly.',
        keywords: ['sore throat', 'mild headache', 'since morning'],
        sampleSentences: [
          'Hi Dr. Sam, I have a bit of a sore throat today.',
          "Hey, I've got a mild headache since this morning.",
        ],
      },
      {
        id: 'ask_advice',
        titleZh: '问非处方药',
        goalZh: '问有没有非处方药（over-the-counter）推荐，顺便问怎么吃',
        goalEn: 'Ask for an over-the-counter option or dosage.',
        keywords: ['over-the-counter', 'recommend', 'how often'],
        sampleSentences: [
          'Do you have anything over-the-counter for that?',
          'What would you recommend, and how often should I take it?',
        ],
      },
      {
        id: 'safety_check',
        titleZh: '确认不犯困',
        goalZh: '回答过敏史，强调下午要工作需要不犯困配方（non-drowsy）',
        goalEn: 'Answer the safety check about allergies and non-drowsy.',
        keywords: ['no allergies', 'non-drowsy', 'work later'],
        sampleSentences: [
          'No allergies at all, and non-drowsy please—I have work later!',
          "Nope, I'm not allergic to anything. Non-drowsy would be great.",
        ],
      },
      {
        id: 'pay',
        titleZh: '买单道谢',
        goalZh: '确认价格并点击 TAP TO PAY 付款，感谢药剂师',
        goalEn: 'Confirm the total, tap to pay, and thank Dr. Sam.',
        keywords: ['tap my card', 'appreciate it', 'Thanks'],
        sampleSentences: [
          "I'll take a pack. Can I tap my card?",
          'Really appreciate your help! Paying now.',
        ],
      },
    ],
    openingEn: "Hi there! Welcome to Green Pharmacy. Feeling a bit under the weather today?",
    openingZh: '你好！欢迎来到街角药房。今天感觉有点不太舒服吗？',
    openingEnSimple: 'Hi! How can I help? Sore throat or headache?',
    openingZhSimple: '你好！有什么可以帮你？喉咙痛还是头疼？',
    npcPersonaPrompt: `You are Dr. Sam, a calm, friendly community pharmacist at "GREEN PHARMACY".
Over-the-counter items: Throat lozenges ($5.50, soothing honey-lemon, non-drowsy), Pain reliever ($6.50, non-drowsy), Vitamin C pack ($7.00).
Story twist for Step 3: Ask a realistic pharmacist safety check—whether they have any drug allergies and if they need a non-drowsy formula for work.`,
  },
];

export const CUSTOM_SCENARIO_IDEAS = [
  {
    label: '💼 外企产品经理面试',
    prompt: '下周要面一家海外科技公司的 AI 产品经理，面试官很看重项目指标和用户痛点',
  },
  {
    label: '🏠 跟美国房东讨回押金',
    prompt: '我在纽约退租，房东找借口想扣我 300 美元清洁押金，我要礼貌但坚定地把押金要回来',
  },
  {
    label: '🏨 酒店入住要求升级安静房',
    prompt: '刚飞完长途到达国外酒店前台办入住，想礼貌问能不能安排高层安静房间或免费升级',
  },
  {
    label: '✈️ 机场行李丢失找地勤',
    prompt: '下飞机发现托运行李没出来，在机场行李查询台跟地勤沟通追踪行李并申请应急赔偿',
  },
];
