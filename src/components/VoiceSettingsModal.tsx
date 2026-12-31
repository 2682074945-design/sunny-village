import React, { useState } from 'react';
import { RotateCcw, Volume2, X } from 'lucide-react';
import {
  CHARACTER_VOICE_CATALOG,
  CharacterVoiceMap,
  DEFAULT_CHARACTER_VOICES,
  loadCharacterVoices,
  saveCharacterVoices,
  speakEnglish,
  VoiceProfile,
} from '../services/speech';

interface VoiceSettingsModalProps {
  onClose: () => void;
}

const CHARACTER_ROWS: {
  profile: keyof CharacterVoiceMap;
  title: string;
  subtitle: string;
  sampleText: string;
}[] = [
  {
    profile: 'mochi_zh',
    title: '🐱 店猫 Mochi（中文）',
    subtitle: '悄悄话提示 & 互动复盘中文声线',
    sampleText: '喵~ 老板你好呀，今天也要元气满满卖咖啡哦！',
  },
  {
    profile: 'mochi_en',
    title: '🐱 店猫 Mochi（英文示范）',
    subtitle: '教你跟读英文时的萌宠声线',
    sampleText: 'Meow! Try saying: Sorry, we are out of oat milk!',
  },
  {
    profile: 'customer',
    title: '☕ 咖啡店顾客（Chloe 等）',
    subtitle: '进店点单的顾客默认英文音色',
    sampleText: 'Morning! Could I get a hot oat milk latte, please?',
  },
  {
    profile: 'ben',
    title: '🧺 原料市场 Uncle Ben',
    subtitle: '热情爽朗的批发摊主大叔',
    sampleText: 'Fresh beans just arrived! I can give you 15 percent off!',
  },
  {
    profile: 'rose',
    title: '🌱 农场邻居 Rose',
    subtitle: '温柔聊种植与浇水的邻居姐姐',
    sampleText: 'Your coffee beans look so happy in the sun today!',
  },
  {
    profile: 'leo',
    title: '🌳 广场邻居 Leo',
    subtitle: '爱聊周末与天气的阳光邻家小哥',
    sampleText: 'Hey neighbor! How was your weekend? Go anywhere fun?',
  },
  {
    profile: 'mia',
    title: '🥐 烘焙坊面包师 Mia',
    subtitle: '优雅甜美的街角英伦面包师',
    sampleText: 'Welcome! Fresh butter croissants pair wonderfully with your coffee!',
  },
  {
    profile: 'emma',
    title: '📸 美食博主 Emma',
    subtitle: '广场偶遇的豪爽美食探店赞助人',
    sampleText: 'Ooh, tell me about your coffee shop! I love supporting local founders!',
  },
  {
    profile: 'gus',
    title: '🌊 湖畔老船长 Captain Gus',
    subtitle: '爱聊环球旅行故事的豪爽水手',
    sampleText: 'Ahoy friend! Have you ever traveled by the sea? Tell me your dream trip!',
  },
];

export const VoiceSettingsModal: React.FC<VoiceSettingsModalProps> = ({
  onClose,
}) => {
  const [voices, setVoices] = useState<CharacterVoiceMap>(loadCharacterVoices);
  const [testingProfile, setTestingProfile] = useState<string | null>(null);

  const handleChange = (profile: keyof CharacterVoiceMap, voiceId: string) => {
    const next = { ...voices, [profile]: voiceId };
    setVoices(next);
    saveCharacterVoices(next);
  };

  const handleTest = (profile: VoiceProfile, text: string) => {
    setTestingProfile(profile);
    speakEnglish(
      text,
      1.0,
      {
        onEnd: () => setTestingProfile((cur) => (cur === profile ? null : cur)),
      },
      profile
    );
  };

  const handleReset = () => {
    setVoices(DEFAULT_CHARACTER_VOICES);
    saveCharacterVoices(DEFAULT_CHARACTER_VOICES);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg max-h-[84vh] overflow-y-auto rounded-3xl border border-white/15 bg-slate-900 p-5 text-white shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-amber-300">
              🎙️ Character Neural Voices · 角色配音工坊
            </h3>
            <p className="text-[11px] text-slate-400">
              基于开源 Edge Neural TTS 真人级神经语音，每个角色均可独立换声线并即时试听
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {CHARACTER_ROWS.map((row) => {
            const options = CHARACTER_VOICE_CATALOG[row.profile];
            const isTesting = testingProfile === row.profile;
            return (
              <div
                key={row.profile}
                className="rounded-2xl border border-white/10 bg-white/5 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">{row.title}</div>
                    <div className="text-[10px] text-slate-400">{row.subtitle}</div>
                  </div>
                  <button
                    onClick={() => handleTest(row.profile, row.sampleText)}
                    className={`flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
                      isTesting
                        ? 'bg-emerald-400 text-slate-950 animate-pulse'
                        : 'bg-white/10 text-amber-200 hover:bg-white/20'
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    {isTesting ? '播放中...' : '试听'}
                  </button>
                </div>

                <select
                  value={voices[row.profile]}
                  onChange={(e) => handleChange(row.profile, e.target.value)}
                  className="mt-2 w-full rounded-xl border border-white/15 bg-slate-800 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                >
                  {options.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
          <button
            onClick={handleReset}
            className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/10"
          >
            <RotateCcw className="h-3.5 w-3.5" /> 恢复默认萌音
          </button>
          <button
            onClick={onClose}
            className="rounded-xl bg-amber-400 px-4 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-300"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
};
