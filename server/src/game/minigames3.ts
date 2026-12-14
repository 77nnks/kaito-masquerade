// 絵で解くミニゲーム4本(展示室の間違い探し・消えた品・宝石の鑑定・破れた肖像画)。
// 絵の部品の組み合わせはサーバーが決め、クライアントはそれを描くだけ。
import {
  type GemParams,
  type GemsPuzzle,
  ITEM_COLORS,
  type ItemKind,
  type JigsawPuzzle,
  type Level,
  type MissingPuzzle,
  type SceneItem,
  type SpotDiffPuzzle,
} from "../../../shared/src/protocol";
import type { Generated } from "./minigames";
import { type Rng, pick, randInt, shuffle } from "./rng";

const ITEM_KINDS: ItemKind[] = ["vase", "candle", "clock", "bust", "painting", "books", "goblet", "mask", "perfume", "globe", "teapot", "musicbox"];

function randomItem(rng: Rng, kind?: ItemKind): SceneItem {
  return { kind: kind ?? pick(rng, ITEM_KINDS), color: randInt(rng, 0, ITEM_COLORS.length - 1), flip: rng() < 0.5, detail: randInt(rng, 0, 2) };
}

// 左右対称の絵は、向きを変えても見た目が変わらない
export const SYMMETRIC_KINDS: ItemKind[] = ["vase", "candle", "bust", "goblet"];

const sameItem = (a: SceneItem | null, b: SceneItem | null) => JSON.stringify(a) === JSON.stringify(b);

const parseSet = (g: number | string) =>
  String(g)
    .split(",")
    .filter((x) => x !== "")
    .map(Number)
    .sort((a, b) => a - b)
    .join(",");

// ---------------- 展示室の間違い探し ----------------

type Change = "remove" | "kind" | "color" | "flip" | "detail";

function applyChange(rng: Rng, item: SceneItem, change: Change): SceneItem | null {
  switch (change) {
    case "remove":
      return null;
    case "kind":
      return { ...item, kind: pick(rng, ITEM_KINDS.filter((k) => k !== item.kind)) };
    case "color": {
      let c = item.color;
      while (c === item.color) c = randInt(rng, 0, ITEM_COLORS.length - 1);
      return { ...item, color: c };
    }
    case "flip":
      return { ...item, flip: !item.flip };
    case "detail":
      return { ...item, detail: (item.detail + randInt(rng, 1, 2)) % 3 };
  }
}

export function generateSpotDiff(rng: Rng, level: Level = 2): Generated<SpotDiffPuzzle> {
  const [cols, rows] = { 1: [4, 2], 2: [5, 2], 3: [6, 2] }[level];
  const count = { 1: 3, 2: 4, 3: 5 }[level];
  // 難しいほど、気づきにくい変化(向き・飾り)が増える
  const changes: Change[] = { 1: ["remove", "kind", "color"], 2: ["remove", "kind", "color", "flip", "detail"], 3: ["color", "flip", "detail", "detail", "kind"] }[level] as Change[];
  const n = cols * rows;
  const before = Array.from({ length: n }, () => randomItem(rng));
  const after: (SceneItem | null)[] = before.map((x) => ({ ...x }));
  const spots = shuffle(
    rng,
    before.map((_, i) => i),
  ).slice(0, count);
  for (const i of spots) {
    const usable = changes.filter((c) => c !== "flip" || !SYMMETRIC_KINDS.includes(before[i].kind));
    after[i] = applyChange(rng, before[i], pick(rng, usable));
  }
  const answer = [...spots].sort((a, b) => a - b).join(",");
  return {
    puzzle: { kind: "spotdiff", cols, rows, before, after, count },
    answer,
    check: (g) => parseSet(g) === answer,
  };
}

// ---------------- 消えた品 ----------------

export function generateMissing(rng: Rng, level: Level = 2): Generated<MissingPuzzle> {
  const n = { 1: 6, 2: 8, 3: 10 }[level];
  const count = level === 1 ? 1 : 2;
  const viewMs = { 1: 8000, 2: 7000, 3: 6000 }[level];
  // 同じ種類の品は置かない(どれが消えたか言葉でも区別できるように)
  const kinds = shuffle(rng, ITEM_KINDS).slice(0, n);
  const before = kinds.map((k) => randomItem(rng, k));
  const gone = shuffle(
    rng,
    before.map((_, i) => i),
  ).slice(0, count);
  const rest = before.filter((_, i) => !gone.includes(i));
  // ふつう以上は、残った品の並びも入れ替わる
  const after = level === 1 ? rest : shuffle(rng, rest);
  const options = shuffle(rng, before);
  const answer = gone
    .map((i) => options.indexOf(before[i]))
    .sort((a, b) => a - b)
    .join(",");
  return {
    puzzle: { kind: "missing", before, after, viewMs, options, count },
    answer,
    check: (g) => parseSet(g) === answer,
  };
}

// ---------------- 宝石の鑑定 ----------------

export function gemKey(g: GemParams): string {
  return `${g.shape}-${g.color}-${g.facets}-${g.spark}-${g.inclusion}`;
}

export function generateGems(rng: Rng, level: Level = 2): Generated<GemsPuzzle> {
  const n = { 1: 9, 2: 12, 3: 16 }[level];
  const base: GemParams = {
    shape: randInt(rng, 0, 2),
    color: randInt(rng, 0, 4),
    facets: randInt(rng, 5, 8),
    spark: randInt(rng, 0, 3),
    inclusion: randInt(rng, 0, 2),
    rot: 0,
  };
  // 偽物: 段階が上がるほど小さな違い
  const fake = { ...base };
  const diffs: (keyof GemParams)[] = { 1: ["color", "shape"], 2: ["facets", "spark"], 3: ["spark", "inclusion"] }[level] as (keyof GemParams)[];
  const key = pick(rng, diffs);
  if (key === "color") fake.color = (base.color + randInt(rng, 1, 4)) % 5;
  else if (key === "shape") fake.shape = (base.shape + randInt(rng, 1, 2)) % 3;
  else if (key === "facets") fake.facets = base.facets + pick(rng, [-1, 1]);
  else if (key === "spark") fake.spark = (base.spark + 2) % 4;
  else fake.inclusion = (base.inclusion + randInt(rng, 1, 2)) % 3;
  // やさしい以外は、全部の宝石がばらばらに回っている(回っているだけなら本物)
  const turn = () => (level === 1 ? 0 : randInt(rng, 0, 7) * 45);
  const answer = randInt(rng, 0, n - 1);
  const gems = Array.from({ length: n }, (_, i) => ({ ...(i === answer ? fake : base), rot: turn() }));
  return { puzzle: { kind: "gems", gems }, answer };
}

// ---------------- 破れた肖像画 ----------------

export function checkJigsaw(p: JigsawPuzzle, given: number | string): boolean {
  const slots = String(given).split(",");
  const n = p.cols * p.rows;
  if (slots.length !== n) return false;
  const used = new Set<number>();
  return slots.every((s, k) => {
    const [piece, turns] = s.split(".").map(Number);
    if (!Number.isInteger(piece) || piece < 0 || piece >= n || used.has(piece)) return false;
    used.add(piece);
    const pc = p.pieces[piece];
    return pc.src === k && (((pc.rot + (turns || 0)) % 4) + 4) % 4 === 0;
  });
}

export function generateJigsaw(rng: Rng, level: Level = 2): Generated<JigsawPuzzle> {
  const [cols, rows] = { 1: [2, 2], 2: [3, 3], 3: [3, 3] }[level];
  const n = cols * rows;
  const order = shuffle(
    rng,
    Array.from({ length: n }, (_, i) => i),
  );
  // むずかしいは破片が回っている
  const pieces = order.map((src) => ({ src, rot: level === 3 ? randInt(rng, 0, 3) : 0 }));
  const puzzle: JigsawPuzzle = {
    kind: "jigsaw",
    cols,
    rows,
    portrait: { persona: randInt(rng, 0, 11), mask: randInt(rng, 0, 3), bg: randInt(rng, 0, 3), seed: randInt(rng, 0, 9999) },
    pieces,
  };
  const answer = Array.from({ length: n }, (_, k) => {
    const i = pieces.findIndex((p) => p.src === k);
    return `${i}.${(4 - pieces[i].rot) % 4}`;
  }).join(",");
  return { puzzle, answer, check: (g) => checkJigsaw(puzzle, g) };
}

export { sameItem as _sameItem };
