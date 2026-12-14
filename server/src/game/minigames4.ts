// 絵で解くミニゲーム2本(影絵合わせ・香水の調合)。絵は ChatGPT で描いた画像を使う。
import { type Level, type PerfumePuzzle, SHADOW_ITEM_LABEL, type ShadowPuzzle } from "../../../shared/src/protocol";
import type { Generated } from "./minigames";
import { type Rng, pick, randInt, shuffle } from "./rng";

// ---------------- 影絵合わせ ----------------

/**
 * 品ごとの影の画像のキー(img/shadow-<キー>.webp)。
 * 問題には品の番号ではなくこのキーを送る(画像の名前から答えが分からないように)。
 */
export const SHADOW_KEYS: string[] = ["bbb9066b", "a965c818", "4e67cb6d", "ab6f9598", "ac22599d", "cc5662db", "03b4f036", "021dc4d2", "0ea7d74d", "1b41b8a9", "abf04b31", "2cc6fb34", "b6ed70d2", "afddfc49", "89f95be9", "af919765"];

const parseSet = (g: number | string) =>
  String(g)
    .split(",")
    .filter((x) => x !== "")
    .map(Number)
    .sort((a, b) => a - b)
    .join(",");

export function generateShadow(rng: Rng, level: Level = 2): Generated<ShadowPuzzle> {
  const items = SHADOW_ITEM_LABEL.map((_, i) => i);
  const count = { 1: 2, 2: 3, 3: 3 }[level];
  const nOptions = { 1: 6, 2: 8, 3: 10 }[level];
  const chosen = shuffle(rng, items).slice(0, count);
  const others = shuffle(rng, items.filter((i) => !chosen.includes(i))).slice(0, nOptions - count);
  const options = shuffle(rng, [...chosen, ...others]);
  // 影は横に並べ、難しいほど重ねる
  const shadows = chosen.map((item, i) => ({
    key: SHADOW_KEYS[item] ?? `x${item}`,
    x: 0.5 + (i - (count - 1) / 2) * { 1: 0.3, 2: 0.22, 3: 0.17 }[level] + (rng() - 0.5) * 0.05,
    y: 0.5 + (rng() - 0.5) * 0.2,
    rot: level === 3 ? pick(rng, [-35, -20, 20, 35, 90, 180]) : level === 2 ? randInt(rng, -15, 15) : 0,
    flip: level >= 2 && rng() < 0.5,
    scale: 0.9 + rng() * 0.3,
  }));
  const answer = chosen
    .map((item) => options.indexOf(item))
    .sort((a, b) => a - b)
    .join(",");
  return { puzzle: { kind: "shadow", shadows, options, count }, answer, check: (g) => parseSet(g) === answer };
}

// ---------------- 香水の調合 ----------------

/** 元の香水の色(はっきり違う色だけ) */
export const PERFUME_COLORS = ["#d6304a", "#3a7bd5", "#e8c230", "#3fae6a", "#9b59d0", "#f08a3c", "#f2f2f2"];

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** 滴数の割合で色を混ぜる(全部0なら null) */
export function mixPerfume(bases: string[], drops: number[]): string | null {
  const total = drops.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  const rgb = [0, 1, 2].map((k) => Math.round(bases.reduce((sum, c, i) => sum + hex(c)[k] * (drops[i] ?? 0), 0) / total));
  return `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** 割合が同じなら同じ答え(2:2:0 と 1:1:0 は同じ色) */
export function perfumeRatioKey(drops: number[]): string {
  const g = drops.reduce((a, b) => gcd(a, b), 0) || 1;
  return drops.map((d) => d / g).join(":");
}

export function generatePerfume(rng: Rng, level: Level = 2): Generated<PerfumePuzzle> {
  const n = level === 1 ? 2 : 3;
  const maxDrops = level === 3 ? 4 : 3;
  const bases = shuffle(rng, PERFUME_COLORS).slice(0, n);
  // どの元の香水も1滴以上使い、どれも同じ割合にはしない(混ぜた色が分かりにくくなりすぎないように)
  let drops: number[];
  do {
    drops = bases.map(() => randInt(rng, 1, maxDrops));
  } while (n > 1 && drops.every((d) => d === drops[0]) && level > 1);
  const target = mixPerfume(bases, drops)!;
  const answer = drops.join(",");
  const parse = (g: number | string) =>
    String(g)
      .split(",")
      .map((x) => Math.max(0, Math.min(maxDrops, Math.floor(Number(x) || 0))));
  return {
    puzzle: { kind: "perfume", bases, target, maxDrops },
    answer,
    check: (g) => {
      const d = parse(g);
      // 見た目の色が見本と同じなら正解(割合がちがっても、丸めた色が同じになることがある)
      return d.length === n && d.some((x) => x > 0) && mixPerfume(bases, d) === target;
    },
    wrongPenaltyMs: 3000,
  };
}
