// BGM。曲のファイルがなくても鳴るように、WebAudio でその場で演奏する。
// 曲は「種類(prefs.bgmStyle)× 場面(Track)」の組み合わせ。どれも既存曲を使わないオリジナル。
//   classic: 舞踏会のワルツ・ピチカートの捜査・心臓の鼓動(もとからの曲)
//   comical: にぎやかでドタバタ。ピコピコの主旋律に、びよーん・ポンなどの音が混ざる
//   edm:     4つ打ちのダンス曲。盛り上げて一気に弾ける構成
// assets/manifest.json の sfx に "bgm-<曲名>"(classic)か "bgm-<種類>-<曲名>" のファイルがあれば、そちらをくり返し再生する。
import { sfxUrl } from "./assets";
import { BASE_BGM_VOLUME, type BgmStyle, onPrefs, prefs, setPrefs, volumeOf } from "./prefs";
import { audio } from "./sfx";

export type Track = "waltz" | "investigate" | "tension" | "none";

export const isBgmOn = () => prefs().bgmOn;

let current: Track = "none";
let currentStyle: BgmStyle = prefs().bgmStyle;
let master: GainNode | null = null;
let pump: GainNode | null = null;
let timer: number | null = null;
let nextTime = 0;
let step = 0;
let fileEl: HTMLAudioElement | null = null;
let noiseBuf: AudioBuffer | null = null;

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
/** 初期値の音量で以前と同じ大きさになる、曲の大きさ */
const level = () => (0.55 * volumeOf("bgm")) / BASE_BGM_VOLUME;

function out(a: AudioContext): GainNode {
  if (!master) {
    master = a.createGain();
    master.gain.value = 0;
    const comp = a.createDynamicsCompressor();
    master.connect(comp).connect(a.destination);
  }
  return master;
}

/** ダンス曲の「うねり」用。拍ごとに一瞬小さくなる出口 */
function pumpBus(a: AudioContext): GainNode {
  if (!pump) {
    pump = a.createGain();
    pump.connect(out(a));
  }
  return pump;
}

/** 1音。type と減衰で音色を変える。cutoff を渡すと高い音を削る */
function note(
  a: AudioContext,
  n: number,
  t: number,
  dur: number,
  vol: number,
  type: OscillatorType = "triangle",
  attack = 0.01,
  opts: { dest?: AudioNode; cutoff?: number; detune?: number; slideTo?: number } = {},
) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(midi(n), t);
  if (opts.slideTo !== undefined) o.frequency.exponentialRampToValueAtTime(midi(opts.slideTo), t + dur * 0.8);
  if (opts.detune) o.detune.value = opts.detune;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node: AudioNode = o;
  if (opts.cutoff) {
    const f = a.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = opts.cutoff;
    node = o.connect(f);
  }
  node.connect(g).connect(opts.dest ?? out(a));
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** 少しずつずらした のこぎり波を重ねた、厚みのある音 */
function supersaw(a: AudioContext, n: number, t: number, dur: number, vol: number, cutoff: number, dest?: AudioNode, attack = 0.02) {
  for (const d of [-14, 0, 14]) note(a, n, t, dur, vol / 2.2, "sawtooth", attack, { dest, cutoff, detune: d });
}

/** オルゴール風(基音 + 2オクターブ上の倍音) */
function bell(a: AudioContext, n: number, t: number, vol: number) {
  note(a, n, t, 1.2, vol, "sine", 0.005);
  note(a, n + 24, t, 0.4, vol * 0.25, "sine", 0.005);
}

function noiseSrc(a: AudioContext): AudioBufferSourceNode {
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  return src;
}

/** 雑音を使う打楽器(ハイハット・スネア・拍手など) */
function hit(a: AudioContext, t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, dest?: AudioNode) {
  const src = noiseSrc(a);
  const f = a.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(dest ?? out(a));
  src.start(t);
  src.stop(t + dur + 0.02);
}

function hat(a: AudioContext, t: number, vol: number, dur = 0.05) {
  hit(a, t, dur, vol, "highpass", 7000);
}

/** 盛り上げの「シューッ」(だんだん高く・大きくなる雑音) */
function riser(a: AudioContext, t: number, dur: number, vol: number) {
  const src = noiseSrc(a);
  const f = a.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 3;
  f.frequency.setValueAtTime(400, t);
  f.frequency.exponentialRampToValueAtTime(9000, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur);
  g.gain.linearRampToValueAtTime(0, t + dur + 0.02);
  src.loop = true;
  src.connect(f).connect(g).connect(out(a));
  src.start(t);
  src.stop(t + dur + 0.05);
}

/** バスドラム(音程が素早く下がる低音) */
function kick(a: AudioContext, t: number, vol: number) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  o.connect(g).connect(out(a));
  o.start(t);
  o.stop(t + 0.4);
}

/** 拍の頭で一瞬音を小さくして、ダンス曲らしいうねりを作る */
function duck(a: AudioContext, t: number, sec: number) {
  const g = pumpBus(a).gain;
  g.setValueAtTime(0.25, t);
  g.linearRampToValueAtTime(1, t + sec);
}

/** びよーん / ピューッ(音程がゆれながら動く) */
function gag(a: AudioContext, t: number, from: number, to: number, dur: number, vol: number) {
  const o = a.createOscillator();
  const lfo = a.createOscillator();
  const lg = a.createGain();
  const g = a.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  lfo.frequency.value = 16;
  lg.gain.value = Math.min(from, to) * 0.07;
  lfo.connect(lg).connect(o.frequency);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out(a));
  o.start(t);
  lfo.start(t);
  o.stop(t + dur + 0.05);
  lfo.stop(t + dur + 0.05);
}

/** 木魚・カウベル風の短い音 */
function block(a: AudioContext, t: number, freq: number, vol: number) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = "square";
  o.frequency.value = freq;
  const f = a.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  f.Q.value = 4;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  o.connect(f).connect(g).connect(out(a));
  o.start(t);
  o.stop(t + 0.1);
}

type Play = (a: AudioContext, t: number, beat: number) => void;
interface Song {
  secPerBeat: number;
  play: Play;
}

// ================= classic(もとからの曲) =================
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

const waltz: Play = (a, t, beat) => {
  const bar = Math.floor(beat / 3) % WALTZ_CHORDS.length;
  const pos = beat % 3;
  const [root, chord] = WALTZ_CHORDS[bar];
  if (pos === 0) note(a, root - 12, t, 0.9, 0.22, "triangle");
  else chord.forEach((n) => note(a, n, t, 0.35, 0.07, "sine", 0.02));
  const m = WALTZ_MELODY[beat % WALTZ_MELODY.length];
  if (m !== null && Math.floor(beat / WALTZ_MELODY.length) % 2 === 1) bell(a, m, t, 0.08);
};

// 捜査(4拍子): ピチカートの低音と秒針のような刻み。ニ短調
const INV_BASS = [50, 50, 57, 50, 53, 50, 57, 55, 50, 50, 57, 50, 58, 57, 55, 52];
const INV_MELODY: (number | null)[] = [null, null, 74, null, 77, null, 76, 74, null, null, 73, null, 74, null, null, null];

const investigate: Play = (a, t, beat) => {
  // beat は8分音符
  const i = beat % 16;
  note(a, INV_BASS[i] - 12, t, 0.18, 0.2, "triangle", 0.003);
  hat(a, t, i % 2 === 0 ? 0.05 : 0.025);
  const phrase = Math.floor(beat / 16) % 4;
  const m = INV_MELODY[i];
  if (m !== null && phrase >= 2) bell(a, m - (phrase === 3 ? 2 : 0), t, 0.06);
};

// 告発: ゆっくりした心臓の鼓動と低い持続音
const tension: Play = (a, t, beat) => {
  const i = beat % 8;
  if (i === 0 || i === 1) note(a, 33, t, 0.35, 0.35, "sine", 0.005);
  if (i === 0) {
    const n = [45, 44, 45, 41][Math.floor(beat / 8) % 4];
    note(a, n, t, 3.6, 0.05, "sawtooth", 1.2);
    note(a, n + 7, t, 3.6, 0.03, "triangle", 1.2);
  }
  if (i === 4 && Math.floor(beat / 8) % 2 === 1) bell(a, 81 - (Math.floor(beat / 16) % 3), t, 0.04);
};

// ================= comical(にぎやか・ドタバタ) =================
// ハ長調 C - A7 - Dm - G7 の跳ねる伴奏。8分音符単位
const COM_CHORDS: [number, number[]][] = [
  [48, [64, 67, 72]],
  [45, [61, 64, 67]],
  [50, [65, 69, 74]],
  [43, [65, 67, 71]],
];
// 1小節8音 × 4小節のメロディ。null は休み
const COM_MELODY: (number | null)[] = [
  72, 76, 79, null, 84, null, 79, 76,
  73, null, 76, 79, 81, 79, 76, null,
  74, 77, 81, null, 77, 81, 86, null,
  83, 81, 79, 77, 74, null, 71, null,
];

const comicalMain: Play = (a, t, beat) => {
  const i = beat % 8;
  const bar = Math.floor(beat / 8);
  const [root, chord] = COM_CHORDS[bar % 4];
  // ブン・チャッの伴奏
  if (i % 2 === 0) note(a, root - (i === 4 ? 5 : 0) - 12, t, 0.15, 0.2, "square", 0.003, { cutoff: 900 });
  else chord.forEach((n) => note(a, n - 12, t, 0.08, 0.04, "square", 0.003, { cutoff: 2500 }));
  hat(a, t, i % 2 === 1 ? 0.06 : 0.025, 0.03);
  if (i === 2 || i === 6) hit(a, t, 0.1, 0.12, "bandpass", 1800);
  // メロディは2周目から。ピコピコの矩形波に1オクターブ上を薄く重ねる
  const m = COM_MELODY[beat % COM_MELODY.length];
  if (m !== null && Math.floor(beat / 32) % 4 !== 0) {
    note(a, m, t, 0.14, 0.05, "square", 0.004, { cutoff: 5000 });
    note(a, m + 12, t, 0.1, 0.015, "square", 0.004);
  }
  // 4小節ごとに、ドタバタの合いの手
  const gagAt = beat % 32;
  if (gagAt === 31) {
    const kind = Math.floor(beat / 32) % 4;
    if (kind === 0) gag(a, t, 300, 1400, 0.3, 0.07);
    else if (kind === 1) gag(a, t, 700, 150, 0.4, 0.08);
    else if (kind === 2) [0, 1, 2].forEach((k) => block(a, t + k * 0.07, 800 + k * 200, 0.08));
    else hit(a, t, 0.4, 0.12, "highpass", 5000);
  }
};

// こっそり捜査: 抜き足差し足の低音と、カチコチ鳴る木魚
const SNEAK_BASS: (number | null)[] = [45, null, 47, null, 48, null, 49, null, 50, null, 49, null, 48, null, 47, 44];
const comicalSneak: Play = (a, t, beat) => {
  const i = beat % 16;
  const b = SNEAK_BASS[i];
  if (b !== null) note(a, b - 12, t, 0.12, 0.2, "square", 0.003, { cutoff: 700 });
  block(a, t, i % 4 === 0 ? 1200 : 900, i % 2 === 0 ? 0.05 : 0.02);
  const phrase = Math.floor(beat / 16) % 4;
  if (phrase >= 2 && (i === 3 || i === 11)) note(a, 81 + (phrase === 3 ? 3 : 0), t, 0.1, 0.04, "square", 0.003, { cutoff: 4000 });
  if (i === 15 && phrase === 3) gag(a, t, 900, 200, 0.35, 0.06);
  if (i === 7 && phrase === 1) [0, 1, 2, 3].forEach((k) => note(a, 76 + k, t + k * 0.05, 0.06, 0.03, "square", 0.002));
};

// ドタバタの告発: 小太鼓のロールと、一段ずつ上がる「ジャン」
const comicalTension: Play = (a, t, beat) => {
  const i = beat % 16;
  hit(a, t, 0.06, i % 2 === 0 ? 0.07 : 0.04, "bandpass", 2000);
  const step4 = Math.floor(beat / 16) % 4;
  if (i === 0) {
    const r = 45 + step4;
    note(a, r - 12, t, 0.5, 0.2, "square", 0.003, { cutoff: 800 });
    [0, 3, 6].forEach((d) => note(a, r + 12 + d, t, 0.35, 0.03, "sawtooth", 0.005, { cutoff: 3000 }));
  }
  if (i === 8) note(a, 33 + step4, t, 0.3, 0.2, "sine", 0.005);
  if (i === 15 && step4 === 3) {
    hit(a, t + 0.05, 0.9, 0.12, "highpass", 4000);
    gag(a, t, 200, 1200, 0.3, 0.05);
  }
};

// ================= edm(盛り上がるダンス曲) =================
// ヘ短調 Fm - D♭ - A♭ - E♭。16分音符単位、16小節で1周(前奏4・盛り上げ4・本番8)
const EDM_CHORDS: [number, number[]][] = [
  [41, [65, 68, 72]],
  [37, [65, 68, 73]],
  [44, [63, 68, 72]],
  [39, [63, 67, 70]],
];
// 本番の主旋律(2小節 = 32ステップ)。[ステップ, 音, 長さ(ステップ)]
const EDM_LEAD: [number, number, number][][] = [
  [[0, 77, 3], [3, 80, 3], [6, 84, 2], [8, 82, 2], [10, 80, 2], [12, 77, 4], [16, 80, 3], [19, 82, 3], [22, 85, 2], [24, 84, 4], [28, 80, 4]],
  [[0, 80, 3], [3, 84, 3], [6, 87, 2], [8, 85, 2], [10, 84, 2], [12, 82, 4], [16, 80, 3], [19, 79, 3], [22, 80, 6], [28, 75, 2], [30, 77, 2]],
];
// 前奏・捜査で流れるきらきらした分散和音
const ARP = [0, 1, 2, 1, 0, 2, 1, 2];

const sixteenth = 60 / 128 / 4;

function edmBar(beat: number) {
  return Math.floor(beat / 16);
}

const edmMain: Play = (a, t, beat) => {
  const i = beat % 16;
  const bar = edmBar(beat) % 16;
  const [root, chord] = EDM_CHORDS[bar % 4];
  const section = bar < 4 ? "intro" : bar < 8 ? "build" : "drop";
  const dest = pumpBus(a);
  // 和音の厚い音(小節の頭で鳴らし、うねらせる)
  if (i === 0) {
    const cutoff = section === "intro" ? 900 : section === "build" ? 900 + (bar - 4) * 600 : 4200;
    chord.forEach((n) => supersaw(a, n - 12, t, sixteenth * 16, section === "drop" ? 0.06 : 0.04, cutoff, dest, 0.05));
  }
  // 分散和音
  if (section !== "drop" || i % 2 === 1) {
    const n = chord[ARP[i % 8]] + (i >= 8 ? 12 : 0);
    note(a, n, t, sixteenth * 1.5, section === "drop" ? 0.02 : 0.035, "square", 0.003, { cutoff: 3500 });
  }
  // 打楽器
  if (section === "drop") {
    if (i % 4 === 0) {
      kick(a, t, 0.55);
      duck(a, t, sixteenth * 3);
    }
    if (i === 4 || i === 12) hit(a, t, 0.18, 0.2, "bandpass", 1500);
    if (i % 4 === 2) hat(a, t, 0.08, 0.09);
    if (i % 2 === 1) hat(a, t, 0.025);
    // うねる低音(裏拍)
    if (i % 4 === 2) note(a, root, t, sixteenth * 1.8, 0.16, "sawtooth", 0.005, { dest, cutoff: 700 });
    // 主旋律
    const phrase = EDM_LEAD[Math.floor((bar - 8) / 2) % 2];
    const pos = beat % 32;
    for (const [s, n, len] of phrase) {
      if (s === pos) {
        supersaw(a, n, t, sixteenth * len, 0.075, 5200);
        note(a, n + 12, t, sixteenth * len, 0.012, "square", 0.005);
      }
    }
  } else if (section === "build") {
    if (i % 4 === 0) kick(a, t, 0.4);
    // 小太鼓が細かくなっていく
    const every = bar === 4 ? 8 : bar === 5 ? 4 : bar === 6 ? 2 : 1;
    if (i % every === 0) hit(a, t, 0.1, 0.06 + (bar - 4) * 0.03 + (i / 16) * 0.03, "bandpass", 1500 + (bar - 4) * 300);
    if (bar === 4 && i === 0) riser(a, t, sixteenth * 64, 0.12);
    if (i % 4 === 2) note(a, root, t, sixteenth * 1.5, 0.08, "sawtooth", 0.005, { cutoff: 400 + (bar - 4) * 200 });
  } else {
    if (i % 4 === 2) hat(a, t, 0.04);
    if (i === 0) note(a, root - 12, t, sixteenth * 14, 0.12, "sine", 0.2);
  }
};

// 捜査: 速めの4つ打ちと、低めの分散和音だけで走り続ける
const edmDrive: Play = (a, t, beat) => {
  const i = beat % 16;
  const bar = edmBar(beat);
  const [root, chord] = EDM_CHORDS[[0, 0, 1, 3][bar % 4]];
  const dest = pumpBus(a);
  if (i % 4 === 0) {
    kick(a, t, 0.45);
    duck(a, t, sixteenth * 3);
  }
  if (i % 4 === 2) hat(a, t, 0.06, 0.07);
  else hat(a, t, 0.02);
  if (i === 12 && bar % 2 === 1) hit(a, t, 0.15, 0.12, "bandpass", 1500);
  note(a, i % 2 === 0 ? root : root + 12, t, sixteenth * 0.9, 0.11, "sawtooth", 0.003, { dest, cutoff: 600 + (bar % 8) * 120 });
  if (bar % 8 >= 4) note(a, chord[ARP[i % 8]] + 12, t, sixteenth, 0.022, "square", 0.003, { cutoff: 3000 });
};

// 告発: 盛り上げだけをくり返す(鼓動のような低音と、高くなっていく音)
const edmBuild: Play = (a, t, beat) => {
  const i = beat % 16;
  const bar = edmBar(beat) % 4;
  if (i === 0 || i === 3) kick(a, t, i === 0 ? 0.45 : 0.25);
  if (i === 0) {
    note(a, 29, t, sixteenth * 16, 0.12, "sawtooth", 0.4, { cutoff: 300 + bar * 150 });
    if (bar === 0) riser(a, t, sixteenth * 64, 0.07);
  }
  if (bar === 3 && i % 2 === 0) hit(a, t, 0.08, 0.04 + i * 0.006, "bandpass", 1800);
  if (i % 4 === 2) note(a, 77 + bar, t, sixteenth * 2, 0.02, "square", 0.004, { cutoff: 4000 });
};

const SONGS: Record<BgmStyle, Record<Exclude<Track, "none">, Song>> = {
  classic: {
    waltz: { secPerBeat: 60 / 138, play: waltz },
    investigate: { secPerBeat: 60 / 112 / 2, play: investigate },
    tension: { secPerBeat: 60 / 132 / 2, play: tension },
  },
  comical: {
    waltz: { secPerBeat: 60 / 152 / 2, play: comicalMain },
    investigate: { secPerBeat: 60 / 116 / 2, play: comicalSneak },
    tension: { secPerBeat: 60 / 120 / 4, play: comicalTension },
  },
  edm: {
    waltz: { secPerBeat: sixteenth, play: edmMain },
    investigate: { secPerBeat: 60 / 136 / 4, play: edmDrive },
    tension: { secPerBeat: sixteenth, play: edmBuild },
  },
};

export const BGM_STYLES: { id: BgmStyle; name: string; desc: string }[] = [
  { id: "classic", name: "仮面舞踏会", desc: "ワルツとオルゴール。落ち着いた標準の曲" },
  { id: "comical", name: "ドタバタ大騒ぎ", desc: "ピコピコ音に、びよーん・ポンの合いの手" },
  { id: "edm", name: "盛り上がりダンス", desc: "4つ打ちで盛り上げ、一気に弾ける" },
];

function schedule() {
  const a = audio();
  if (!a || current === "none" || a.state !== "running") return;
  const tr = SONGS[currentStyle][current];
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

function fileFor(track: Exclude<Track, "none">): string | null {
  const style = currentStyle;
  return style === "classic" ? sfxUrl(`bgm-${track}`) : sfxUrl(`bgm-${style}-${track}`);
}

/** 場面に合わせて曲を切り替える(同じ曲なら何もしない) */
export function playTrack(track: Track, force = false) {
  if (!isBgmOn() || volumeOf("bgm") === 0) track = "none";
  if (track === current && currentStyle === prefs().bgmStyle && !force) return;
  current = track;
  currentStyle = prefs().bgmStyle;
  fileEl?.pause();
  fileEl = null;
  const a = audio();
  if (!a) return;
  if (track === "none") {
    fade(0, 0.6);
    return;
  }
  const url = fileFor(track);
  if (url) {
    fade(0, 0.3);
    fileEl = new Audio(url);
    fileEl.loop = true;
    fileEl.volume = Math.min(1, level() / 0.55 * 0.5);
    void fileEl.play().catch(() => {});
    return;
  }
  // 少し間をあけて新しい曲を頭から
  fade(0, 0.4);
  nextTime = a.currentTime + 0.5;
  step = 0;
  setTimeout(() => current === track && fade(level(), 1.2), 450);
  if (timer === null) timer = window.setInterval(schedule, 60);
}

/** 音量だけ変わったとき、曲を止めずに大きさを合わせる */
function applyVolume() {
  if (fileEl) fileEl.volume = Math.min(1, (level() / 0.55) * 0.5);
  if (current !== "none") fade(level(), 0.15);
}

let lastScene: () => Track = () => "waltz";
/** 設定が変わったときに戻る場面を教えてもらう */
export function followScene(fn: () => Track) {
  lastScene = fn;
}

onPrefs((p, changed) => {
  if (!audio()) return;
  const playing = current !== "none";
  if (changed.includes("bgmOn") || (changed.some((k) => k === "master" || k === "bgm") && !playing && volumeOf("bgm") > 0)) {
    playTrack(lastScene(), true);
  } else if (changed.includes("bgmStyle") && playing) {
    playTrack(current, true);
  } else if (changed.some((k) => k === "master" || k === "bgm")) {
    if (volumeOf("bgm") === 0) playTrack("none");
    else applyVolume();
  }
  void p;
});

export function setBgm(on: boolean, track: Track) {
  setPrefs({ bgmOn: on });
  playTrack(on ? track : "none", true);
}
