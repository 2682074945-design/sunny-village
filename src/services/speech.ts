// 浏览器 Web Speech API 封装（支持 continuous 持续收音，防止学口语思考停顿被强行截断）

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let speakGeneration = 0;
const clientAudioCache = new Map<string, string>();

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSttSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

export function isTtsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  speakGeneration++;
  activeUtterance = null;
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (isTtsSupported()) {
    window.speechSynthesis.cancel();
  }
}

export type VoiceProfile =
  | 'default'
  | 'mochi_zh'
  | 'mochi_en'
  | 'ben'
  | 'rose'
  | 'leo'
  | 'customer'
  | 'mia'
  | 'gus'
  | 'emma';

export type CharacterVoiceMap = Record<Exclude<VoiceProfile, 'default'>, string>;

export const DEFAULT_CHARACTER_VOICES: CharacterVoiceMap = {
  mochi_zh: 'zh-CN-XiaoyiNeural',
  mochi_en: 'en-US-AnaNeural',
  customer: 'en-US-AriaNeural',
  ben: 'en-US-AndrewNeural',
  rose: 'en-US-JennyNeural',
  leo: 'en-US-BrianNeural',
  mia: 'en-GB-SoniaNeural', // 甜美英伦面包师 Mia！
  gus: 'en-AU-WilliamNeural', // 豪爽澳洲老船长 Gus！
  emma: 'en-US-AvaNeural', // 热情美食博主 Emma！
};

export const CHARACTER_VOICE_CATALOG: Record<
  keyof CharacterVoiceMap,
  { id: string; label: string }[]
> = {
  mochi_zh: [
    { id: 'zh-CN-XiaoyiNeural', label: '晓伊 Xiaoyi（超甜活泼萌妹/推荐猫音）' },
    { id: 'zh-CN-XiaoxiaoNeural', label: '晓晓 Xiaoxiao（温柔清脆少女）' },
    { id: 'zh-TW-HsiaoChenNeural', label: '晓臻 HsiaoChen（软糯台湾腔萌音）' },
    { id: 'zh-CN-liaoning-XiaobeiNeural', label: '晓北 Xiaobei（俏皮幽默东北小猫）' },
  ],
  mochi_en: [
    { id: 'en-US-AnaNeural', label: 'Ana（正宗软萌童声/推荐萌宠英文）' },
    { id: 'en-US-EmmaNeural', label: 'Emma（轻快元气少女）' },
    { id: 'en-GB-MaisieNeural', label: 'Maisie（可爱英伦小童声）' },
  ],
  customer: [
    { id: 'en-US-AriaNeural', label: 'Aria（自然活泼美音女声）' },
    { id: 'en-US-AvaNeural', label: 'Ava（温暖亲切咖啡馆常客）' },
    { id: 'en-GB-SoniaNeural', label: 'Sonia（优雅英式女声）' },
    { id: 'en-US-MichelleNeural', label: 'Michelle（甜美清亮美音）' },
  ],
  ben: [
    { id: 'en-US-AndrewNeural', label: 'Andrew（温暖醇厚摊主大叔）' },
    { id: 'en-US-GuyNeural', label: 'Guy（爽朗美式大叔）' },
    { id: 'en-GB-RyanNeural', label: 'Ryan（绅士英式男声）' },
    { id: 'en-AU-WilliamNeural', label: 'William（热情澳洲农场大叔）' },
  ],
  rose: [
    { id: 'en-US-JennyNeural', label: 'Jenny（温柔邻家农场姐姐）' },
    { id: 'en-US-EmmaNeural', label: 'Emma（阳光治愈女声）' },
    { id: 'en-GB-LibbyNeural', label: 'Libby（田园清新英音）' },
  ],
  leo: [
    { id: 'en-US-BrianNeural', label: 'Brian（阳光邻家小哥）' },
    { id: 'en-US-ChristopherNeural', label: 'Christopher（稳重清爽男声）' },
    { id: 'en-US-SteffanNeural', label: 'Steffan（活力青年音）' },
  ],
  mia: [
    { id: 'en-GB-SoniaNeural', label: 'Sonia（优雅英伦面包师）' },
    { id: 'en-GB-LibbyNeural', label: 'Libby（甜美英音少女）' },
    { id: 'en-US-MichelleNeural', label: 'Michelle（温暖美音烘焙师）' },
  ],
  gus: [
    { id: 'en-AU-WilliamNeural', label: 'William（豪爽澳洲老船长）' },
    { id: 'en-GB-RyanNeural', label: 'Ryan（醇厚航海大叔）' },
    { id: 'en-US-GuyNeural', label: 'Guy（低沉水手声线）' },
  ],
  emma: [
    { id: 'en-US-AvaNeural', label: 'Ava（元气美食博主）' },
    { id: 'en-US-EmmaNeural', label: 'Emma（清脆活力女声）' },
    { id: 'en-AU-NatashaNeural', label: 'Natasha（热情澳洲旅行家）' },
  ],
};

const VOICE_STORAGE_KEY = 'lingo_village_neural_voices_v1';

export function loadCharacterVoices(): CharacterVoiceMap {
  try {
    const raw = localStorage.getItem(VOICE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CHARACTER_VOICES };
    return { ...DEFAULT_CHARACTER_VOICES, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CHARACTER_VOICES };
  }
}

export function saveCharacterVoices(map: CharacterVoiceMap): void {
  try {
    localStorage.setItem(VOICE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function speakWithBrowserFallback(
  text: string,
  rate: number,
  profile: VoiceProfile,
  myGen: number,
  callbacks?: { onStart?: () => void; onEnd?: () => void }
): void {
  if (!isTtsSupported()) {
    callbacks?.onEnd?.();
    return;
  }
  window.speechSynthesis.cancel();
  const isZh = profile === 'mochi_zh';
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = isZh ? 'zh-CN' : 'en-US';
  utter.rate = rate;
  utter.pitch = profile === 'ben' ? 0.85 : isZh ? 1.18 : 1.05;

  const voices = window.speechSynthesis.getVoices();
  const preferred = isZh
    ? voices.find((v) => v.lang.toLowerCase().startsWith('zh'))
    : voices.find((v) => /Samantha|Google US English|Alex|Karen/i.test(v.name)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
  if (preferred) utter.voice = preferred;

  let finished = false;
  const finishOnce = () => {
    if (finished || myGen !== speakGeneration) return;
    finished = true;
    activeUtterance = null;
    callbacks?.onEnd?.();
  };
  utter.onstart = () => {
    if (myGen === speakGeneration) callbacks?.onStart?.();
  };
  utter.onend = finishOnce;
  utter.onerror = finishOnce;
  activeUtterance = utter;
  window.speechSynthesis.speak(utter);

  const estimatedMs = Math.max(2500, Math.min(18000, text.length * 110));
  window.setTimeout(() => {
    if (!finished && myGen === speakGeneration && !window.speechSynthesis.speaking) {
      finishOnce();
    }
  }, estimatedMs);
}

/** 静默预热指定台词与声线的神经网络语音（同时预热后端连接池与前端音频缓存，开场 0ms 秒播！） */
export function prefetchTts(
  text: string,
  rate = 1.0,
  profile: VoiceProfile = 'default'
): void {
  const clean = text.trim();
  if (!clean || typeof window === 'undefined') return;
  const voiceMap = loadCharacterVoices();
  const neuralVoice =
    profile === 'default' ? voiceMap.customer : voiceMap[profile] || voiceMap.customer;
  const neuralPitch = profile === 'mochi_zh' ? '+6Hz' : '+0Hz';
  const cacheKey = `${neuralVoice}|${rate.toFixed(2)}|${neuralPitch}|${clean}`;
  if (clientAudioCache.has(cacheKey)) return;

  fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: clean,
      voice: neuralVoice,
      rate,
      pitch: neuralPitch,
    }),
  })
    .then(async (res) => {
      if (!res.ok) return;
      const blob = await res.blob();
      if (blob.size < 200) return;
      if (!clientAudioCache.has(cacheKey)) {
        clientAudioCache.set(cacheKey, URL.createObjectURL(blob));
      }
    })
    .catch(() => {
      // silent prefetch failure
    });
}

/** 优先使用开源 Edge Neural TTS 真人配音级多角色语音，断网/静态部署时自动无缝回退浏览器语音 */
export function speakEnglish(
  text: string,
  rate = 1.0,
  callbacks?: { onStart?: () => void; onEnd?: () => void },
  profile: VoiceProfile = 'default'
): void {
  const clean = text.trim();
  if (!clean) {
    callbacks?.onEnd?.();
    return;
  }

  stopSpeaking();
  const myGen = speakGeneration;

  const voiceMap = loadCharacterVoices();
  const neuralVoice =
    profile === 'default' ? voiceMap.customer : voiceMap[profile] || voiceMap.customer;
  // Subtle natural cute lift for Mochi Chinese (+6Hz is sweet & natural on Neural voice!)
  const neuralPitch = profile === 'mochi_zh' ? '+6Hz' : '+0Hz';
  const cacheKey = `${neuralVoice}|${rate.toFixed(2)}|${neuralPitch}|${clean}`;

  const playBlobUrl = (blobUrl: string) => {
    if (myGen !== speakGeneration) return;
    const audio = new Audio(blobUrl);
    activeAudioEl = audio;
    let done = false;
    const finish = () => {
      if (done || myGen !== speakGeneration) return;
      done = true;
      if (activeAudioEl === audio) activeAudioEl = null;
      callbacks?.onEnd?.();
    };
    audio.onplay = () => {
      if (myGen === speakGeneration) callbacks?.onStart?.();
    };
    audio.onended = finish;
    audio.onerror = () => {
      if (myGen !== speakGeneration) return;
      speakWithBrowserFallback(clean, rate, profile, myGen, callbacks);
    };
    audio.play().catch(() => {
      if (myGen !== speakGeneration) return;
      speakWithBrowserFallback(clean, rate, profile, myGen, callbacks);
    });
  };

  const cachedUrl = clientAudioCache.get(cacheKey);
  if (cachedUrl) {
    playBlobUrl(cachedUrl);
    return;
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3500);

  fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: clean,
      voice: neuralVoice,
      rate,
      pitch: neuralPitch,
    }),
    signal: controller.signal,
  })
    .then(async (res) => {
      window.clearTimeout(timeout);
      if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
      const blob = await res.blob();
      if (blob.size < 200) throw new Error('Empty audio');
      const url = URL.createObjectURL(blob);
      if (clientAudioCache.size > 100) {
        const oldest = clientAudioCache.keys().next().value;
        if (oldest) {
          URL.revokeObjectURL(clientAudioCache.get(oldest)!);
          clientAudioCache.delete(oldest);
        }
      }
      clientAudioCache.set(cacheKey, url);
      playBlobUrl(url);
    })
    .catch(() => {
      window.clearTimeout(timeout);
      if (myGen !== speakGeneration) return;
      speakWithBrowserFallback(clean, rate, profile, myGen, callbacks);
    });
}

/** 专供萌宠 Mochi 的软萌神经网络中文语音（默认 zh-CN-XiaoyiNeural） */
export function speakMochiChinese(
  textZh: string,
  callbacks?: { onStart?: () => void; onEnd?: () => void }
): void {
  speakEnglish(textZh, 1.04, callbacks, 'mochi_zh');
}

export interface SttSession {
  stop: () => void;
  abort: () => void;
  getLatestText: () => string;
}

export function startEnglishRecognition(
  callbacks: {
    onInterim: (text: string) => void;
    onFinal: (text: string) => void;
    onError: (code: string, message: string) => void;
    onEnd: (hadText: boolean) => void;
  },
  options?: { continuous?: boolean; lang?: 'en-US' | 'zh-CN' }
): SttSession | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    callbacks.onError(
      'unsupported',
      '当前浏览器不支持原生语音识别（建议用 Chrome / Edge 或直接打字）'
    );
    callbacks.onEnd(false);
    return null;
  }

  const continuous = options?.continuous ?? false;
  const rec = new Ctor();
  rec.lang = options?.lang ?? 'en-US';
  rec.continuous = continuous;
  rec.interimResults = true;

  let latestCombined = '';
  let abortedByUser = false;
  let finalEmitted = false;

  rec.onresult = (event) => {
    // 从 0 重建完整文本，确保 continuous=true 下多段停顿无缝拼接、绝不丢词或重复
    const parts: string[] = [];
    for (let i = 0; i < event.results.length; i++) {
      const seg = event.results[i]?.[0]?.transcript?.trim();
      if (seg) parts.push(seg);
    }
    latestCombined = parts.join(' ').replace(/\s+/g, ' ').trim();
    if (latestCombined) {
      callbacks.onInterim(latestCombined);
    }
  };

  rec.onerror = (event) => {
    if (abortedByUser || event.error === 'aborted') return;
    if (event.error === 'not-allowed') {
      callbacks.onError('not-allowed', '麦克风权限被拒绝，请在浏览器地址栏允许麦克风权限');
    } else if (event.error === 'no-speech') {
      callbacks.onError('no-speech', '未检测到说话声音');
    } else {
      callbacks.onError(event.error, `语音识别提示: ${event.error}`);
    }
  };

  rec.onend = () => {
    if (abortedByUser) {
      callbacks.onEnd(false);
      return;
    }
    const cleaned = latestCombined.trim();
    if (cleaned && !finalEmitted) {
      finalEmitted = true;
      callbacks.onFinal(cleaned);
    }
    callbacks.onEnd(Boolean(cleaned));
  };

  try {
    rec.start();
  } catch (err) {
    callbacks.onError(
      'start-failed',
      err instanceof Error ? err.message : '无法启动语音识别'
    );
    callbacks.onEnd(false);
    return null;
  }

  return {
    stop: () => rec.stop(),
    abort: () => {
      abortedByUser = true;
      rec.abort();
    },
    getLatestText: () => latestCombined.trim(),
  };
}
