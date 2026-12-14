// 設定の値(音量・BGMの種類・画面など)。localStorage に1つの JSON で保存する。
// 画面(settings.ts)・BGM(music.ts)・効果音(sfx.ts)が同じ値を読み書きする。

export type BgmStyle = "classic" | "comical" | "edm";
export type SfxStyle = "classic" | "comical";
export type WindowSize = "1280x820" | "1600x1000" | "1920x1080";

export interface Prefs {
  /** 全体の音量 0〜100 */
  master: number;
  /** BGMの音量 0〜100 */
  bgm: number;
  /** 効果音の音量 0〜100 */
  sfx: number;
  bgmOn: boolean;
  sfxOn: boolean;
  bgmStyle: BgmStyle;
  sfxStyle: SfxStyle;
  bigText: boolean;
  reduceMotion: boolean;
  fullscreen: boolean;
  windowSize: WindowSize;
}

export const DEFAULT_PREFS: Prefs = {
  master: 80,
  bgm: 70,
  sfx: 80,
  bgmOn: true,
  sfxOn: true,
  bgmStyle: "classic",
  sfxStyle: "classic",
  bigText: false,
  reduceMotion: false,
  fullscreen: false,
  windowSize: "1280x820",
};

const KEY = "km.settings";
let cache: Prefs | null = null;
const listeners = new Set<(p: Prefs, changed: (keyof Prefs)[]) => void>();

function load(): Prefs {
  let saved: Partial<Prefs> = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    saved = {};
  }
  const p = { ...DEFAULT_PREFS, ...saved };
  // 以前の切り替えボタン(効果音・BGM・文字の大きさ)の値を引き継ぐ
  if (!localStorage.getItem(KEY)) {
    if (localStorage.getItem("km.muted") === "1") p.sfxOn = false;
    if (localStorage.getItem("km.bgm") === "0") p.bgmOn = false;
    if (localStorage.getItem("km.bigText") === "1") p.bigText = true;
  }
  return p;
}

export function prefs(): Prefs {
  if (!cache) cache = load();
  return cache;
}

export function setPrefs(patch: Partial<Prefs>) {
  const before = prefs();
  const changed = (Object.keys(patch) as (keyof Prefs)[]).filter((k) => before[k] !== patch[k]);
  if (changed.length === 0) return;
  cache = { ...before, ...patch };
  localStorage.setItem(KEY, JSON.stringify(cache));
  listeners.forEach((fn) => fn(cache!, changed));
}

export function resetPrefs() {
  setPrefs({ ...DEFAULT_PREFS });
}

export function onPrefs(fn: (p: Prefs, changed: (keyof Prefs)[]) => void) {
  listeners.add(fn);
}

/** 全体音量 × 種類ごとの音量(0〜1)。聞こえ方に合わせて2乗のカーブにする */
export function volumeOf(kind: "bgm" | "sfx"): number {
  const p = prefs();
  const on = kind === "bgm" ? p.bgmOn : p.sfxOn;
  if (!on) return 0;
  const v = (p.master / 100) * (p[kind] / 100);
  return v * v;
}

/** 初期値での音量(この値のときに、以前と同じ大きさで鳴るようにする基準) */
export const BASE_VOLUME = ((DEFAULT_PREFS.master / 100) * (DEFAULT_PREFS.sfx / 100)) ** 2;
export const BASE_BGM_VOLUME = ((DEFAULT_PREFS.master / 100) * (DEFAULT_PREFS.bgm / 100)) ** 2;
