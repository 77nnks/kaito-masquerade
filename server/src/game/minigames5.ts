// 脳トレのミニゲーム3本(封蝋の印章・ダンスの足取り・金貨の勘定)。絵はどれも図形で描く。
import type { CoinsPuzzle, DancePuzzle, Level, SealPuzzle } from "../../../shared/src/protocol";
import type { Generated } from "./minigames";
import { type Rng, pick, randInt, shuffle } from "./rng";

// ---------------- 封蝋の印章 ----------------

/** 模様を時計回りに90度回す */
export function rotateCells(cells: number[], n: number): number[] {
  const out = new Array(n * n).fill(0);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) out[c * n + (n - 1 - r)] = cells[r * n + c];
  return out;
}

/** 模様を左右反転する(指輪を押すと、封蝋には左右が反対の形が残る) */
export function flipCells(cells: number[], n: number): number[] {
  const out = new Array(n * n).fill(0);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) out[r * n + (n - 1 - c)] = cells[r * n + c];
  return out;
}

function rotations(cells: number[], n: number): string[] {
  const out: string[] = [];
  let x = cells;
  for (let k = 0; k < 4; k++) {
    out.push(x.join(""));
    x = rotateCells(x, n);
  }
  return out;
}

/** 回して同じになる模様を同じものとみなすための名前 */
export function sealKey(cells: number[], n: number): string {
  return rotations(cells, n).sort()[0];
}

/** この指輪で押すと、この封蝋になるか(指輪を左右反転して回すと封蝋と同じ) */
export function ringMakesSeal(ring: number[], seal: number[], n: number): boolean {
  return rotations(seal, n).includes(flipCells(ring, n).join(""));
}

function rotateTimes(cells: number[], n: number, k: number): number[] {
  let x = cells;
  for (let i = 0; i < k; i++) x = rotateCells(x, n);
  return x;
}

/** 彫りのマスを1つ、隣の空きマスへずらす(よく似た偽の指輪) */
function nudge(rng: Rng, cells: number[], n: number): number[] | null {
  const filled = shuffle(
    rng,
    cells.map((v, i) => (v ? i : -1)).filter((i) => i >= 0),
  );
  for (const i of filled) {
    const r = Math.floor(i / n);
    const c = i % n;
    const near = shuffle(rng, [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ]).filter(([y, x]) => y >= 0 && y < n && x >= 0 && x < n && !cells[y * n + x]);
    if (near.length === 0) continue;
    const out = [...cells];
    out[i] = 0;
    out[near[0][0] * n + near[0][1]] = 1;
    return out;
  }
  return null;
}

export function generateSeal(rng: Rng, level: Level = 2): Generated<SealPuzzle> {
  const n = level === 1 ? 3 : 4;
  const nRings = { 1: 3, 2: 4, 3: 5 }[level];
  const fill = level === 1 ? [4, 5] : [6, 7];
  for (let tries = 0; tries < 500; tries++) {
    // 指輪の彫り。左右反転すると、回しても元に戻らない形(左右の区別がつく形)にする
    const count = randInt(rng, fill[0], fill[1]);
    const on = new Set(shuffle(rng, [...Array(n * n).keys()]).slice(0, count));
    const design = [...Array(n * n).keys()].map((i) => (on.has(i) ? 1 : 0));
    const mirrored = flipCells(design, n);
    if (sealKey(mirrored, n) === sealKey(design, n)) continue;
    const used = new Set([sealKey(design, n)]);
    // 偽の指輪: 封蝋とそっくり同じ向きの彫り(左右反転を忘れるとこれを選ぶ)と、1マスだけずれたもの
    const fakes: number[][] = [mirrored];
    used.add(sealKey(mirrored, n));
    for (let k = 0; k < 40 && fakes.length < nRings - 1; k++) {
      const base = fakes.length % 2 === 1 ? design : mirrored;
      const f = nudge(rng, base, n);
      if (!f) continue;
      const key = sealKey(f, n);
      if (used.has(key)) continue;
      used.add(key);
      fakes.push(f);
    }
    if (fakes.length < nRings - 1) continue;
    const ringsRaw = shuffle(rng, [design, ...fakes]);
    const answer = ringsRaw.indexOf(design);
    // ★2から指輪を回して並べ、★3は封蝋も少し傾ける
    const rings = ringsRaw.map((cells) => ({ cells: level === 1 ? cells : rotateTimes(cells, n, randInt(rng, 0, 3)) }));
    const tilt = level === 3 ? pick(rng, [-1, 1]) * randInt(rng, 12, 25) : 0;
    const puzzle: SealPuzzle = { kind: "seal", size: n, seal: { cells: mirrored, tilt }, rings };
    // 正解の指輪がちょうど1つになっているか確かめる
    if (rings.filter((r) => ringMakesSeal(r.cells, mirrored, n)).length !== 1) continue;
    return { puzzle, answer };
  }
  throw new Error("封蝋の印章の問題を作れませんでした");
}

// ---------------- ダンスの足取り ----------------

export function generateDance(rng: Rng, level: Level = 2): Generated<DancePuzzle> {
  const size = level === 3 ? 4 : 3;
  const nSteps = { 1: 4, 2: 6, 3: 5 }[level];
  const steps: number[] = [];
  while (steps.length < nSteps) {
    const t = randInt(rng, 0, size * size - 1);
    if (t === steps[steps.length - 1]) continue; // 同じタイルが続くと光ったのが分かりにくい
    steps.push(t);
  }
  const reverse = level === 3;
  const answer = (reverse ? [...steps].reverse() : steps).join("-");
  return { puzzle: { kind: "dance", size, steps, stepMs: { 1: 750, 2: 650, 3: 700 }[level], reverse }, answer };
}

// ---------------- 金貨の勘定 ----------------

export const COIN_VALUES = [1, 5, 10];

export function generateCoins(rng: Rng, level: Level = 2): Generated<CoinsPuzzle> {
  const types = level === 1 ? [1, 2] : [0, 1, 2];
  const count = { 1: randInt(rng, 6, 8), 2: randInt(rng, 10, 13), 3: randInt(rng, 12, 15) }[level];
  const nFake = level === 3 ? randInt(rng, 2, 3) : 0;
  // 卓を 6×3 の区画に分けて、重ならないように置く
  const cols = 6;
  const rows = 3;
  const slots = shuffle(rng, [...Array(cols * rows).keys()]).slice(0, count);
  const fakeIdx = new Set(shuffle(rng, [...Array(count).keys()]).slice(0, nFake));
  const coins = slots.map((s, i) => ({
    type: pick(rng, types),
    fake: fakeIdx.has(i),
    x: ((s % cols) + 0.5 + (rng() - 0.5) * 0.35) / cols,
    y: (Math.floor(s / cols) + 0.5 + (rng() - 0.5) * 0.3) / rows,
    rot: level === 1 ? 0 : randInt(rng, -40, 40),
  }));
  const answer = coins.filter((c) => !c.fake).reduce((sum, c) => sum + COIN_VALUES[c.type], 0);
  return { puzzle: { kind: "coins", values: COIN_VALUES, coins }, answer };
}
