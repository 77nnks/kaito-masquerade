// BGM。曲のファイルがなくても鳴るように、WebAudio でその場で演奏する。
// assets/manifest.json の sfx に "bgm-<曲名>" のファイルがあれば、そちらをくり返し再生する。
import { sfxUrl } from "./assets";
import { audio } from "./sfx";

export type Track = "waltz" | "investigate" | "tension" | "none";

const BGM_KEY = "km.bgm";
export const isBgmOn = () => localStorage.getItem(BGM_KEY) !== "0";

let current: Track = "none";
let master: GainNode | null = null;
let timer: number | null = null;
let nextTime = 0;
let step = 0;
let fileEl: HTMLAudioElement | null = null;
let noise: AudioBuffer | null = null;

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

function out(a: AudioContext): GainNode {
  if (!master) {
    master = a.createGain();
    master.gain.value = 0;
    const comp = a.createDynamicsCompressor();
    master.connect(comp).connect(a.destination);
  }
  return master;
}

/** 1音。type と減衰で音色を変える */
function note(a: AudioContext, n: number, t: number, dur: number, vol: number, type: OscillatorType = "triangle", attack = 0.01) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(midi(n), t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out(a));
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** オルゴール風(基音 + 2オクターブ上の倍音) */
function bell(a: AudioContext, n: number, t: number, vol: number) {
  note(a, n, t, 1.2, vol, "sine", 0.005);
  note(a, n + 24, t, 0.4, vol * 0.25, "sine", 0.005);
}

function hat(a: AudioContext, t: number, vol: number) {
  if (!noise) {
    noise = a.createBuffer(1, a.sampleRate * 0.1, a.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = a.createBufferSource();
  src.buffer = noise;
  const f = a.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = 7000;
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  src.connect(f).connect(g).connect(out(a));
  src.start(t);
}

// --- 曲 ---
// ワルツ(3拍子): 舞踏会の場面。イ短調 Am - Dm - E7 - Am / F - Dm - E - Am
const WALTZ_CHORDS = [
  [57, [60, 64]],
  [50, [62, 65]],
  [52, [62, 68]],
  [57, [60, 64]],
  [53, [57, 60]],
  [50, [62, 65]],
  [52, [59, 64]],
  [57, [60, 64]],
] as [number, number[]][];
// 2小節ごとのメロディ(拍の位置 → 音)。null は休み
const WALTZ_MELODY: (number | null)[] = [
  76, null, 74, 72, null, 71, 69, null, null, 74, null, 72, 71, null, 68, 69, null, null,
  72, null, 71, 69, null, 65, 64, null, 65, 71, null, 69, 68, null, 71, 69, null, null,
];

function waltz(a: AudioContext, t: number, beat: number) {
  const bar = Math.floor(beat / 3) % WALTZ_CHORDS.length;
  const pos = beat % 3;
  const [root, chord] = WALTZ_CHORDS[bar];
  if (pos === 0) note(a, root - 12, t, 0.9, 0.22, "triangle");
  else chord.forEach((n) => note(a, n, t, 0.35, 0.07, "sine", 0.02));
  const m = WALTZ_MELODY[beat % WALTZ_MELODY.length];
  if (m !== null && Math.floor(beat / WALTZ_MELODY.length) % 2 === 1) bell(a, m, t, 0.08);
}

// 捜査(4拍子): ピチカートの低音と秒針のような刻み。ニ短調
const INV_BASS = [50, 50, 57, 50, 53, 50, 57, 55, 50, 50, 57, 50, 58, 57, 55, 52];
const INV_MELODY: (number | null)[] = [null, null, 74, null, 77, null, 76, 74, null, null, 73, null, 74, null, null, null];

function investigate(a: AudioContext, t: number, beat: number) {
  // beat は8分音符
  const i = beat % 16;
  note(a, INV_BASS[i] - 12, t, 0.18, 0.2, "triangle", 0.003);
  hat(a, t, i % 2 === 0 ? 0.05 : 0.025);
  const phrase = Math.floor(beat / 16) % 4;
  const m = INV_MELODY[i];
  if (m !== null && phrase >= 2) bell(a, m - (phrase === 3 ? 2 : 0), t, 0.06);
}

// 告発: ゆっくりした心臓の鼓動と低い持続音
function tension(a: AudioContext, t: number, beat: number) {
  const i = beat % 8;
  if (i === 0 || i === 1) note(a, 33, t, 0.35, 0.35, "sine", 0.005);
  if (i === 0) {
    const n = [45, 44, 45, 41][Math.floor(beat / 8) % 4];
    note(a, n, t, 3.6, 0.05, "sawtooth", 1.2);
    note(a, n + 7, t, 3.6, 0.03, "triangle", 1.2);
  }
  if (i === 4 && Math.floor(beat / 8) % 2 === 1) bell(a, 81 - (Math.floor(beat / 16) % 3), t, 0.04);
}

const TRACKS: Record<Exclude<Track, "none">, { secPerBeat: number; play: typeof waltz }> = {
  waltz: { secPerBeat: 60 / 138, play: waltz },
  investigate: { secPerBeat: 60 / 112 / 2, play: investigate },
  tension: { secPerBeat: 60 / 132 / 2, play: tension },
};

function schedule() {
  const a = audio();
  if (!a || current === "none" || a.state !== "running") return;
  const tr = TRACKS[current];
  // 止まっていた間の拍はまとめて鳴らさない
  if (nextTime < a.currentTime) nextTime = a.currentTime + 0.05;
  while (nextTime < a.currentTime + 0.25) {
    tr.play(a, nextTime, step);
    nextTime += tr.secPerBeat;
    step++;
  }
}

function fade(to: number, sec: number) {
  const a = audio();
  if (!a) return;
  const g = out(a).gain;
  g.cancelScheduledValues(a.currentTime);
  g.setValueAtTime(g.value, a.currentTime);
  g.linearRampToValueAtTime(to, a.currentTime + sec);
}

/** 場面に合わせて曲を切り替える(同じ曲なら何もしない) */
export function playTrack(track: Track) {
  if (!isBgmOn()) track = "none";
  if (track === current) return;
  current = track;
  fileEl?.pause();
  fileEl = null;
  const a = audio();
  if (!a) return;
  if (track === "none") {
    fade(0, 0.6);
    return;
  }
  const url = sfxUrl(`bgm-${track}`);
  if (url) {
    fade(0, 0.3);
    fileEl = new Audio(url);
    fileEl.loop = true;
    fileEl.volume = 0.5;
    void fileEl.play().catch(() => {});
    return;
  }
  // 少し間をあけて新しい曲を頭から
  fade(0, 0.4);
  nextTime = a.currentTime + 0.5;
  step = 0;
  setTimeout(() => current === track && fade(0.55, 1.2), 450);
  if (timer === null) timer = window.setInterval(schedule, 60);
}

export function setBgm(on: boolean, track: Track) {
  localStorage.setItem(BGM_KEY, on ? "1" : "0");
  current = "none";
  playTrack(on ? track : "none");
}
