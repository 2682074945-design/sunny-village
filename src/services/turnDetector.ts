import { DifficultyLevel } from '../types';

export interface TurnEvaluation {
  isIncomplete: boolean;
  waitMs: number;
  reasonZh: string;
}

const COMPLETE_SHORT_PHRASES = new Set([
  'yes',
  'yeah',
  'yep',
  'yup',
  'no',
  'nope',
  'sure',
  'ok',
  'okay',
  'thanks',
  'thank you',
  'hi',
  'hello',
  'hey',
  'morning',
  'good morning',
  'good afternoon',
  'for here',
  'to go',
  'here',
  'by card',
  'card',
  'cash',
  'how much',
  'sounds good',
  'sounds great',
  'no worries',
  'no problem',
  'all good',
  'im good',
  "i'm good",
  'no allergies',
  'non-drowsy',
  'non drowsy',
  'great',
  'awesome',
  'perfect',
  'bye',
  'goodbye',
  'see you',
  'flat white',
  'long black',
  'iced latte',
  'butter croissant',
  'cinnamon roll',
  'sourdough loaf',
  'throat lozenges',
  'pain reliever',
]);

const DANGLING_END_WORDS = new Set([
  // 冠词/限定词
  'a',
  'an',
  'the',
  'my',
  'your',
  'his',
  'her',
  'our',
  'this',
  'that',
  'these',
  'those',
  'some',
  'any',
  'one',
  'two',
  'three',
  // 介词/连词
  'to',
  'for',
  'with',
  'without',
  'of',
  'in',
  'on',
  'at',
  'about',
  'into',
  'from',
  'and',
  'but',
  'or',
  'so',
  'because',
  'if',
  'than',
  'as',
  // 代词/情态/动词起手
  'i',
  "i'd",
  "i'm",
  "i'll",
  "i've",
  'you',
  'we',
  'can',
  'could',
  'would',
  'will',
  'should',
  'may',
  'do',
  'does',
  'did',
  'have',
  'has',
  'am',
  'is',
  'are',
  'want',
  'like',
  'need',
  'get',
  'grab',
  'take',
  'buy',
  'order',
  'make',
  'give',
  'warm',
  'try',
  'ask',
  'recommend',
  'very',
  'really',
  'too',
  'bit',
  'little',
  'kind',
  'sort',
  // 犹豫填充词
  'uh',
  'um',
  'uhh',
  'umm',
  'er',
  'erm',
  'hmm',
  'well',
  'actually',
]);

/**
 * 零延迟前端语义回合检测器（Semantic Endpointing）：
 * - 判断学习者当前停顿是“正在想词还没说完”还是“语义已经完整”
 * - 动态调整静音等待时长，并区分“正常发话”与“卡壳善意接茬”
 */
export function evaluateTurnEnd(
  rawText: string,
  difficulty: DifficultyLevel
): TurnEvaluation {
  const cleaned = rawText
    .trim()
    .toLowerCase()
    .replace(/[.,!?]+$/g, '')
    .trim();

  if (!cleaned) {
    return {
      isIncomplete: true,
      waitMs: 3200,
      reasonZh: '正在聆听…',
    };
  }

  // 常见简短完整回答直接放行
  if (COMPLETE_SHORT_PHRASES.has(cleaned)) {
    const waitMs = difficulty === 'lv1' ? 1650 : difficulty === 'lv2' ? 1350 : 1100;
    return {
      isIncomplete: false,
      waitMs,
      reasonZh: '简短回应已完整',
    };
  }

  const words = cleaned.split(/\s+/).filter(Boolean);
  const lastWord = words[words.length - 1] ?? '';

  // 句尾停在冠词/介词/连词/犹豫词/动词起手 → 明显还在想词！
  if (DANGLING_END_WORDS.has(lastWord)) {
    const waitMs = difficulty === 'lv1' ? 3900 : difficulty === 'lv2' ? 3400 : 2700;
    return {
      isIncomplete: true,
      waitMs,
      reasonZh: '检测到你还在想词，不着急，继续说会自动拼成一整句',
    };
  }

  // 只有 1~2 个词且不在白名单里（比如 "Can I" / "I have"）→ 多给一点思考时间
  if (words.length <= 2) {
    const waitMs = difficulty === 'lv1' ? 3400 : difficulty === 'lv2' ? 2900 : 2300;
    return {
      isIncomplete: true,
      waitMs,
      reasonZh: '句子较短，给你留足时间补充完整',
    };
  }

  // 3 词以上且结尾非悬空词 → 视为语义已完整
  const waitMs = difficulty === 'lv1' ? 1800 : difficulty === 'lv2' ? 1500 : 1200;
  return {
    isIncomplete: false,
    waitMs,
    reasonZh: '语义完整，停顿后自动发送',
  };
}
