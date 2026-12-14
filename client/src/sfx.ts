// 効果音。public/assets/manifest.json の sfx に登録された音があればそれを鳴らし、なければ WebAudio で合成する
import { sfxUrl } from "./assets";
import { BASE_VOLUME, onPrefs, prefs, setPrefs, volumeOf } from "./prefs";
export type SfxName = "click" | "hover" | "correct" | "wrong" | "tick" | "phase" | "reveal" | "count" | "go" | "clue";

let ctx: AudioContext | null = null;
const fileCache = new Map<SfxName, HTMLAudioElement | null>();

export function isMuted(): boolean {
  return !prefs().sfxOn || volumeOf("sfx") === 0;
}

export function setMuted(m: boolean) {
  setPrefs({ sfxOn: !m });
}

/** 初期値の音量を1としたときの、いまの効果音の大きさ */
const sfxRatio = () => volumeOf("sfx") / BASE_VOLUME;

let sfxBus: GainNode | null = null;

/** 音の出口。最初のクリックやキー入力のときに作って鳴らせる状態にする(ブラウザの自動再生の制限のため) */
export function audio(): AudioContext | null {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** 効果音の音量をまとめるつまみ(強すぎる音はコンプレッサーで抑える) */
function bus(a: AudioContext): AudioNode {
  if (!sfxBus) {
    const comp = a.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.connect(a.destination);
    sfxBus = a.createGain();
    sfxBus.gain.value = 1.8 * sfxRatio();
    sfxBus.connect(comp);
  }
  return sfxBus;
}

/** 最初の操作で音を出せるようにする */
export function unlockAudio() {
  const a = audio();
  if (!a) return;
  // 無音を一瞬鳴らすと、WebView2 などで確実に再生が許可される
  const b = a.createBuffer(1, 1, 22050);
  const src = a.createBufferSource();
  src.buffer = b;
  src.connect(a.destination);
  src.start(0);
}

onPrefs((_p, changed) => {
  if (sfxBus && changed.some((k) => k === "master" || k === "sfx" || k === "sfxOn")) sfxBus.gain.value = 1.8 * sfxRatio();
});

function tone(freq: number, dur: number, type: OscillatorType = "sine", gain = 0.12, delay = 0, slideTo?: number) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + delay;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(bus(a));
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
/** 雑音(太鼓・拍手・シャカシャカ用) */
function noise(dur: number, gain: number, freq: number, type: BiquadFilterType = "bandpass", delay = 0) {
  const a = audio();
  if (!a) return;
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate * 0.5, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime + delay;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(bus(a));
  src.start(t);
  src.stop(t + dur + 0.02);
}

/** びよーん(ゆれながら音程が動く) */
function boing(from: number, to: number, dur: number, gain: number, delay = 0) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const lfo = a.createOscillator();
  const lfoGain = a.createGain();
  const g = a.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  lfo.frequency.value = 18;
  lfoGain.gain.value = from * 0.06;
  lfo.connect(lfoGain).connect(o.frequency);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus(a));
  o.start(t);
  lfo.start(t);
  o.stop(t + dur + 0.02);
  lfo.stop(t + dur + 0.02);
}

/** にぎやかな効果音(ポン・びよーん・ファンファーレなど) */
const COMICAL: Record<SfxName, () => void> = {
  click: () => tone(1200, 0.07, "sine", 0.12, 0, 500),
  hover: () => tone(1800, 0.03, "sine", 0.025),
  correct: () => {
    [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.14, "square", 0.05, i * 0.05));
    tone(2637, 0.4, "triangle", 0.07, 0.2);
    noise(0.15, 0.05, 9000, "highpass", 0.2);
  },
  wrong: () => {
    boing(500, 120, 0.5, 0.13);
    tone(140, 0.18, "square", 0.05, 0.05);
    tone(120, 0.25, "square", 0.05, 0.25);
  },
  tick: () => noise(0.03, 0.08, 3000, "bandpass"),
  phase: () => {
    for (let i = 0; i < 10; i++) noise(0.05, 0.05 + i * 0.006, 1800, "bandpass", i * 0.04);
    tone(523, 0.12, "square", 0.05, 0.42);
    tone(784, 0.4, "square", 0.05, 0.54);
    noise(0.5, 0.07, 6000, "highpass", 0.54);
  },
  reveal: () => {
    [523, 659, 784].forEach((f, i) => tone(f, 0.1, "square", 0.05, i * 0.09));
    [1047, 1319, 1568].forEach((f) => tone(f, 0.7, "sawtooth", 0.025, 0.3));
    noise(0.6, 0.08, 7000, "highpass", 0.3);
  },
  count: () => tone(880, 0.1, "square", 0.06, 0, 1320),
  go: () => {
    boing(300, 1600, 0.35, 0.1);
    noise(0.25, 0.08, 5000, "highpass", 0.3);
  },
  clue: () => {
    [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, 0.12, "sine", 0.06, i * 0.045));
  },
};

const SYNTH: Record<SfxName, () => void> = {
  click: () => tone(880, 0.06, "triangle", 0.08),
  hover: () => tone(1320, 0.03, "sine", 0.025),
  correct: () => {
    tone(784, 0.12, "triangle", 0.12);
    tone(1175, 0.25, "triangle", 0.12, 0.09);
  },
  wrong: () => tone(220, 0.3, "sawtooth", 0.06, 0, 140),
  tick: () => tone(1500, 0.03, "square", 0.03),
  phase: () => {
    tone(392, 0.4, "sine", 0.1);
    tone(587, 0.5, "sine", 0.08, 0.12);
    tone(784, 0.7, "sine", 0.06, 0.24);
  },
  reveal: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, "triangle", 0.09, i * 0.1));
  },
  count: () => tone(660, 0.12, "sine", 0.1),
  go: () => tone(990, 0.35, "triangle", 0.12),
  clue: () => {
    tone(1047, 0.2, "sine", 0.07);
    tone(1568, 0.4, "sine", 0.05, 0.08);
  },
};

export function sfx(name: SfxName) {
  if (isMuted()) return;
  if (prefs().sfxStyle === "comical") {
    COMICAL[name]();
    return;
  }
  if (!fileCache.has(name)) {
    const url = sfxUrl(name);
    fileCache.set(name, url ? new Audio(url) : null);
  }
  const file = fileCache.get(name);
  if (file) {
    const c = file.cloneNode() as HTMLAudioElement;
    c.volume = Math.min(1, 0.6 * sfxRatio());
    void c.play().catch(() => SYNTH[name]());
  } else {
    SYNTH[name]();
  }
}
