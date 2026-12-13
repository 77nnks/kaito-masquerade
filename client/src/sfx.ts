// 効果音。public/assets/manifest.json の sfx に登録された音があればそれを鳴らし、なければ WebAudio で合成する
import { sfxUrl } from "./assets";
export type SfxName = "click" | "hover" | "correct" | "wrong" | "tick" | "phase" | "reveal" | "count" | "go" | "clue";

const MUTE_KEY = "km.muted";
let ctx: AudioContext | null = null;
const fileCache = new Map<SfxName, HTMLAudioElement | null>();

export function isMuted(): boolean {
  return localStorage.getItem(MUTE_KEY) === "1";
}

export function setMuted(m: boolean) {
  localStorage.setItem(MUTE_KEY, m ? "1" : "0");
}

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
    sfxBus.gain.value = 1.8;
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
  if (!fileCache.has(name)) {
    const url = sfxUrl(name);
    fileCache.set(name, url ? new Audio(url) : null);
  }
  const file = fileCache.get(name);
  if (file) {
    const c = file.cloneNode() as HTMLAudioElement;
    c.volume = 0.6;
    void c.play().catch(() => SYNTH[name]());
  } else {
    SYNTH[name]();
  }
}
