// 零延迟内置点词查义小词典（涵盖咖啡店 / 农场 / 市场 / 日常寒暄高频词）
// 帮助学习者逐步去掉整句中文拐杖：听不懂某个词时直接点那个词看释义+听发音

const MINI_DICT: Record<string, string> = {
  // Coffee & drinks
  coffee: '咖啡',
  latte: '拿铁',
  americano: '美式咖啡',
  espresso: '浓缩咖啡',
  mocha: '摩卡',
  oat: '燕麦',
  milk: '牛奶',
  regular: '正常的/常规的',
  classic: '经典的',
  hot: '热的',
  iced: '冰的',
  ice: '冰块',
  cold: '冷的',
  warm: '温热的',
  sweet: '甜的',
  sugar: '糖',
  less: '更少/少一点',
  syrup: '糖浆',
  mint: '薄荷',
  cup: '杯子',
  cups: '杯子(复数)',
  drink: '饮品',
  smell: '闻起来',
  smells: '闻起来',
  amazing: '太棒了/超香',
  delicious: '美味的',
  strong: '浓郁的',
  size: '杯型/尺寸',
  large: '大杯',
  medium: '中杯',
  small: '小杯/一点点',
  instead: '代替/换成',
  out: '用完/卖光(out of)',
  sold: '售出(sold out 卖完)',
  recommend: '推荐',
  switch: '更换/改点',

  // Market & buying
  bean: '豆子',
  beans: '咖啡豆',
  pack: '包/份',
  packs: '包(复数)',
  price: '价格',
  prices: '价格',
  discount: '折扣',
  deal: '优惠/划算交易',
  cheaper: '更便宜',
  expensive: '贵的',
  fresh: '新鲜的',
  stock: '库存/现货',
  shipping: '物流/运输',
  rough: '艰难的/紧张的',
  tight: '紧张的/紧俏的',
  bulk: '批量/多买',
  hold: '预留/留着',
  couple: '几个/一对',
  unloaded: '刚卸货',
  arrived: '到达/到货',
  morning: '早上/早安',
  today: '今天',
  buy: '买',
  need: '需要',
  want: '想要',
  total: '总计',
  pay: '付款',
  cost: '花费',
  off: '减价/打折(15% off)',
  favorite: '最喜欢的',
  boss: '老板',
  bargain: '讲价/划算买卖',
  aside: '留在一边(set aside 预留)',

  // Farm & nature
  farm: '农场',
  grow: '种植/生长',
  growing: '正在种植',
  plant: '种/植物',
  planting: '正在播种',
  seed: '种子',
  seeds: '种子',
  soil: '土壤',
  loosen: '松土',
  water: '浇水/水',
  watering: '浇水',
  harvest: '收获',
  ripe: '成熟的',
  sun: '阳光',
  sunny: '晴朗的',
  plenty: '充足的',
  tip: '小技巧/小费',
  lively: '生机勃勃的',

  // Customer service & urgency
  order: '订单/点单',
  ready: '准备好的',
  coming: '马上来(coming right up 马上好)',
  right: '立刻/对的',
  away: '马上(right away 立刻)',
  wait: '等待',
  hurry: '赶快/催促',
  fast: '快地',
  quick: '快速的',
  super: '超级',
  meeting: '会议',
  starts: '开始',
  five: '五',
  minutes: '分钟',
  loud: '吵闹的/大声的',
  truck: '卡车',
  bus: '公交车',
  passes: '开过',
  honks: '按喇叭',
  repeat: '重复/再说一遍',
  again: '再一次',
  catch: '听清/抓住',
  sorry: '抱歉/不好意思',
  problem: '问题',
  worries: '担心(no worries 别担心)',
  lifesaver: '救星',
  question: '问题',
  prefer: '更喜欢',
  please: '请',
  thanks: '谢谢',
  thank: '感谢',
  welcome: '欢迎',
  sure: '当然/没问题',
  great: '很棒的',
  awesome: '太赞了',
  sounds: '听起来',
  lovely: '可爱的/很棒的',
  definitely: '一定会',

  // Daily small talk
  neighbor: '邻居',
  weekend: '周末',
  anywhere: '任何地方',
  fun: '好玩的',
  weather: '天气',
  shop: '小店',
  business: '生意',
  busy: '忙碌的',
  plans: '计划/安排',
  tonight: '今晚',
  close: '打烊/关闭',
  hard: '努力地/困难的',
  working: '工作着',
  relax: '放松',
  relaxing: '令人放松的',
  friends: '朋友们',
  visit: '拜访/光顾',
  park: '公园',
  movie: '电影',
  dinner: '晚饭',
  home: '家',
  later: '晚点/回头',
  soon: '很快',
  catchup: '叙旧',
  hi: '嗨',
  hey: '嘿',
  hello: '你好',
  could: '可以/能(委婉)',
  would: '想要/愿意',
  should: '应该',
  get: '买/拿到/点一杯',
  make: '制作',
  give: '给',
  tell: '告诉',
  know: '知道',
  letting: '让',
  here: '这里',
  there: '那里',
  just: '刚刚/只是',
  really: '真的',
  very: '非常',
  bit: '一点点',
  still: '仍然',
};

/** 清理标点并查询极简中文词义（支持常见复数/动词变形回退） */
export function lookupWordZh(rawWord: string): { clean: string; zh: string | null } {
  const clean = rawWord.replace(/^[^a-zA-Z']+|[^a-zA-Z']+$/g, '');
  const lower = clean.toLowerCase();
  if (!lower) return { clean: '', zh: null };

  if (MINI_DICT[lower]) return { clean, zh: MINI_DICT[lower] };

  // Strip common suffixes
  const candidates: string[] = [];
  if (lower.endsWith("'s") || lower.endsWith("'m") || lower.endsWith("'ll")) {
    candidates.push(lower.split("'")[0]);
  }
  if (lower.endsWith('s') && lower.length > 3) candidates.push(lower.slice(0, -1));
  if (lower.endsWith('es') && lower.length > 4) candidates.push(lower.slice(0, -2));
  if (lower.endsWith('ed') && lower.length > 4) {
    candidates.push(lower.slice(0, -2), lower.slice(0, -1));
  }
  if (lower.endsWith('ing') && lower.length > 5) {
    candidates.push(lower.slice(0, -3), `${lower.slice(0, -3)}e`);
  }

  for (const c of candidates) {
    if (MINI_DICT[c]) return { clean, zh: MINI_DICT[c] };
  }

  return { clean, zh: null };
}
