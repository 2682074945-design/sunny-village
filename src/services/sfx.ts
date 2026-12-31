// 零外部素材 Web Audio API 任天堂/动森风轻量游戏音效合成器（Game Juice）

let audioCtx: AudioContext | null = null;
let sfxMuted = false;

function getCtx(): AudioContext | null {
  if (sfxMuted || typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setSfxMuted(muted: boolean): void {
  sfxMuted = muted;
}

export function isSfxMuted(): boolean {
  return sfxMuted;
}

function playTone(
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'triangle',
  volume = 0.14,
  endFreq?: number
): void {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** 推进任务步 / 普通命中：清脆双音叮咚 */
export function playStepDing(): void {
  playTone(587.33, 0, 0.12, 'triangle', 0.13); // D5
  playTone(880.0, 0.09, 0.18, 'triangle', 0.15); // A5
}

/** 打出技能牌「地道暴击 CRITICAL!」：闪亮三音连击 */
export function playCritHit(): void {
  playTone(523.25, 0, 0.09, 'triangle', 0.15); // C5
  playTone(659.25, 0.07, 0.1, 'triangle', 0.16); // E5
  playTone(1046.5, 0.14, 0.28, 'sine', 0.19); // C6
  playTone(1318.5, 0.18, 0.26, 'triangle', 0.12); // E6
}

/** 烤箱加热 / 热气出炉：微波炉/烤箱清脆「叮！」 */
export function playOvenDing(): void {
  playTone(1567.98, 0, 0.45, 'sine', 0.14); // G6
  playTone(3135.96, 0.01, 0.22, 'sine', 0.05); // overtone
}

/** 3D 实物展示 / 点击弹出：轻快泡泡波普声 */
export function playPropPop(): void {
  playTone(420, 0, 0.09, 'sine', 0.12, 740);
}

/** TAP TO PAY 刷卡：模拟 Apple Pay 双声哔咚 */
export function playTapToPay(): void {
  playTone(987.77, 0, 0.1, 'sine', 0.15); // B5
  playTone(1318.51, 0.1, 0.24, 'sine', 0.17); // E6
}

/** 战利品飞入背包：欢快拾取上滑音 */
export function playItemPickup(): void {
  playTone(523.25, 0, 0.08, 'triangle', 0.13);
  playTone(783.99, 0.07, 0.08, 'triangle', 0.14);
  playTone(1174.66, 0.14, 0.2, 'triangle', 0.15);
}

/** 店铺点亮 / LEVEL UP 升级和弦：动森式庆祝短旋律 */
export function playLevelUp(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
  notes.forEach((f, idx) => {
    playTone(f, idx * 0.075, idx === notes.length - 1 ? 0.42 : 0.14, 'triangle', 0.15);
  });
}

/** 农场浇水：柔和上滑水滴音 */
export function playWaterSplash(): void {
  playTone(340, 0, 0.09, 'sine', 0.11, 560);
  playTone(480, 0.06, 0.1, 'sine', 0.1, 720);
}

/** 农场收获：清脆双跳采摘音 */
export function playHarvestPop(): void {
  playTone(493.88, 0, 0.08, 'triangle', 0.14, 659.25);
  playTone(783.99, 0.07, 0.16, 'triangle', 0.16, 1046.5);
}

/** 收银进账：清脆双金币叮当 */
export function playCoinClink(): void {
  playTone(1174.66, 0, 0.08, 'sine', 0.14); // D6
  playTone(1567.98, 0.07, 0.22, 'sine', 0.16); // G6
}

/** 吧台制作（磨豆/倒液/打奶泡）：轻快气泡节奏 */
export function playCoffeeAction(): void {
  playTone(300, 0, 0.07, 'triangle', 0.1, 440);
  playTone(520, 0.06, 0.1, 'sine', 0.09, 620);
}

/** 咖啡店门口风铃：顾客推门进店 Ding-a-ling! */
export function playDoorChime(): void {
  playTone(1046.5, 0, 0.16, 'sine', 0.11); // C6
  playTone(1318.51, 0.11, 0.24, 'sine', 0.12); // E6
  playTone(1567.98, 0.22, 0.3, 'triangle', 0.09); // G6
}

/** 打烊收银日结和弦：温暖完成感 */
export function playDayComplete(): void {
  const notes = [392.0, 493.88, 587.33, 783.99, 987.77];
  notes.forEach((f, i) => {
    playTone(f, i * 0.09, i === notes.length - 1 ? 0.5 : 0.16, 'triangle', 0.13);
  });
}

/** 砍树开荒音效：清脆木头敲击 + 豁然开朗上扬和弦 */
export function playWoodChop(): void {
  playTone(190, 0, 0.08, 'square', 0.11, 110);
  playTone(210, 0.1, 0.09, 'square', 0.11, 120);
  playTone(523.25, 0.22, 0.14, 'triangle', 0.15);
  playTone(783.99, 0.31, 0.25, 'triangle', 0.16);
}

/** 店猫 Mochi 奶萌软糯猫叫（上扬再软软落下） */
export function playCatMeow(): void {
  playTone(760, 0, 0.08, 'sine', 0.1, 1080);
  playTone(1080, 0.075, 0.14, 'sine', 0.09, 820);
  playTone(1520, 0.02, 0.09, 'triangle', 0.03, 1860);
}

/** Mochi 复盘拍爪盖章奖励音效 */
export function playPawStamp(): void {
  playTone(659.25, 0, 0.08, 'triangle', 0.14);
  playTone(987.77, 0.07, 0.1, 'triangle', 0.15);
  playTone(1318.51, 0.14, 0.24, 'sine', 0.16);
}
