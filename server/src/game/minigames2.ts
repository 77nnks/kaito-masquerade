// 追加のミニゲーム4本(配電盤の修理・席次表の推理・時計塔の針・怪盗の合言葉)。
// どれも各自の画面で操作し、答えを送るとサーバーが判定する。
import type { ClockPuzzle, Level, PasswordPuzzle, SeatingPuzzle, WiringPuzzle } from "../../../shared/src/protocol";
import type { Generated } from "./minigames";
import { type Rng, pick, randInt, shuffle } from "./rng";

// ---------------- 配電盤の修理 ----------------

const N = 1;
const E = 2;
const S = 4;
const W = 8;

/** 右に k 回(90度ずつ)回したときのつながる向き */
export function rotateMask(mask: number, k: number): number {
  let m = mask;
  for (let i = 0; i < ((k % 4) + 4) % 4; i++) m = ((m << 1) | (m >> 3)) & 15;
  return m;
}

/** 電源から電気が届くタイルの集合 */
export function poweredTiles(cols: number, rows: number, masks: number[], source: number): Set<number> {
  const seen = new Set([source]);
  const queue = [source];
  while (queue.length) {
    const i = queue.shift()!;
    const x = i % cols;
    const y = Math.floor(i / cols);
    const links: [number, number, number][] = [
      [N, S, y > 0 ? i - cols : -1],
      [E, W, x < cols - 1 ? i + 1 : -1],
      [S, N, y < rows - 1 ? i + cols : -1],
      [W, E, x > 0 ? i - 1 : -1],
    ];
    for (const [out, back, j] of links) {
      if (j < 0 || seen.has(j)) continue;
      if (masks[i] & out && masks[j] & back) {
        seen.add(j);
        queue.push(j);
      }
    }
  }
  return seen;
}

function parseRotations(given: number | string, n: number): number[] | null {
  const parts = String(given).split(",").map((x) => Number(x));
  if (parts.length !== n || parts.some((x) => !Number.isInteger(x))) return null;
  return parts;
}

export function checkWiring(p: WiringPuzzle, given: number | string): boolean {
  const rot = parseRotations(given, p.tiles.length);
  if (!rot) return false;
  const masks = p.tiles.map((m, i) => rotateMask(m, rot[i]));
  const lit = poweredTiles(p.cols, p.rows, masks, p.source);
  return p.lamps.every((l) => lit.has(l));
}

export function generateWiring(rng: Rng, level: Level = 2): Generated<WiringPuzzle> {
  const [cols, rows] = { 1: [3, 3], 2: [4, 4], 3: [5, 4] }[level];
  const nLamps = { 1: 2, 2: 3, 3: 4 }[level];
  const n = cols * rows;
  for (let attempt = 0; attempt < 200; attempt++) {
    // 迷路のように全部のタイルをつなぐ木を作る(ランダムな深さ優先)
    const masks = new Array<number>(n).fill(0);
    const source = randInt(rng, 0, n - 1);
    const visited = new Set([source]);
    const stack = [source];
    while (stack.length) {
      const i = stack[stack.length - 1];
      const x = i % cols;
      const y = Math.floor(i / cols);
      const next = shuffle(rng, [
        [N, S, y > 0 ? i - cols : -1],
        [E, W, x < cols - 1 ? i + 1 : -1],
        [S, N, y < rows - 1 ? i + cols : -1],
        [W, E, x > 0 ? i - 1 : -1],
      ] as [number, number, number][]).find(([, , j]) => j >= 0 && !visited.has(j));
      if (!next) {
        stack.pop();
        continue;
      }
      const [out, back, j] = next;
      masks[i] |= out;
      masks[j] |= back;
      visited.add(j);
      stack.push(j);
    }
    // ランプは行き止まりのタイル(電源から遠いものを優先)に置く
    const leaves = masks.map((m, i) => i).filter((i) => i !== source && [N, E, S, W].filter((b) => masks[i] & b).length === 1);
    if (leaves.length < nLamps) continue;
    const lamps = shuffle(rng, leaves).slice(0, nLamps).sort((a, b) => a - b);
    // ばらばらに回しておく。answer[i] 回右に回すと元に戻る
    const answer = masks.map(() => randInt(rng, 0, 3));
    const tiles = masks.map((m, i) => rotateMask(m, -answer[i]));
    const puzzle: WiringPuzzle = { kind: "wiring", cols, rows, tiles, source, lamps };
    // 最初から点いているのは作り直す
    if (checkWiring(puzzle, tiles.map(() => 0).join(","))) continue;
    return { puzzle, answer: answer.join(","), check: (g) => checkWiring(puzzle, g) };
  }
  throw new Error("配電盤の問題を作れませんでした");
}

// ---------------- 席次表の推理 ----------------

type SeatClue =
  | { k: "fixed"; a: number; pos: number }
  | { k: "end"; a: number }
  | { k: "adj"; a: number; b: number }
  | { k: "notAdj"; a: number; b: number }
  | { k: "rightNext"; a: number; b: number }
  | { k: "leftOf"; a: number; b: number }
  | { k: "gap1"; a: number; b: number };

/** order[席] = 人。clue を満たすか */
function seatHolds(c: SeatClue, order: number[]): boolean {
  const pos = (p: number) => order.indexOf(p);
  const n = order.length;
  switch (c.k) {
    case "fixed":
      return pos(c.a) === c.pos;
    case "end":
      return pos(c.a) === 0 || pos(c.a) === n - 1;
    case "adj":
      return Math.abs(pos(c.a) - pos(c.b)) === 1;
    case "notAdj":
      return Math.abs(pos(c.a) - pos(c.b)) !== 1;
    case "rightNext":
      return pos(c.b) === pos(c.a) + 1;
    case "leftOf":
      return pos(c.a) < pos(c.b);
    case "gap1":
      return Math.abs(pos(c.a) - pos(c.b)) === 2;
  }
}

function seatText(c: SeatClue, names: string[]): string {
  const a = names[c.a];
  const b = "b" in c ? names[c.b] : "";
  switch (c.k) {
    case "fixed":
      return `${a}は左から${c.pos + 1}番目の席だった`;
    case "end":
      return `${a}は端の席だった`;
    case "adj":
      return `${a}と${b}は隣どうしだった`;
    case "notAdj":
      return `${a}と${b}は隣ではなかった`;
    case "rightNext":
      return `${a}のすぐ右隣は${b}だった`;
    case "leftOf":
      return `${a}は${b}より左に座っていた`;
    case "gap1":
      return `${a}と${b}の間には、ちょうど1人座っていた`;
  }
}

function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (const p of permutations(n - 1)) for (let i = 0; i <= p.length; i++) out.push([...p.slice(0, i), n - 1, ...p.slice(i)]);
  return out;
}

export function generateSeating(rng: Rng, names: string[], level: Level = 2): Generated<SeatingPuzzle> & { debug: { clues: SeatClue[] } } {
  const n = { 1: 4, 2: 5, 3: 6 }[level];
  const people = shuffle(rng, names).slice(0, n);
  const all = permutations(n);
  for (let attempt = 0; attempt < 50; attempt++) {
    const order = shuffle(
      rng,
      people.map((_, i) => i),
    );
    const pos = (p: number) => order.indexOf(p);
    // 正しい証言をひとつ作る
    const randomClue = (): SeatClue => {
      const a = randInt(rng, 0, n - 1);
      let b = randInt(rng, 0, n - 2);
      if (b >= a) b++;
      const kinds: SeatClue["k"][] = ["adj", "notAdj", "rightNext", "leftOf", "gap1", "end"];
      if (level === 1) kinds.push("fixed", "rightNext");
      const k = pick(rng, kinds);
      switch (k) {
        case "fixed":
          return { k, a, pos: pos(a) };
        case "end":
          return { k, a: pick(rng, [order[0], order[n - 1]]) };
        case "adj":
          return { k, a: order[Math.min(pos(a), n - 2)], b: order[Math.min(pos(a), n - 2) + 1] };
        case "rightNext": {
          const i = Math.min(pos(a), n - 2);
          return { k, a: order[i], b: order[i + 1] };
        }
        case "gap1": {
          const i = Math.min(pos(a), n - 3);
          return { k, a: order[i], b: order[i + 2] };
        }
        case "leftOf":
          return pos(a) < pos(b) ? { k, a, b } : { k, a: b, b: a };
        case "notAdj":
          return Math.abs(pos(a) - pos(b)) !== 1 ? { k, a, b } : { k: "leftOf", a: pos(a) < pos(b) ? a : b, b: pos(a) < pos(b) ? b : a };
      }
    };
    const clues: SeatClue[] = [];
    let candidates = all;
    for (let i = 0; i < 40 && candidates.length > 1; i++) {
      const c = randomClue();
      const narrowed = candidates.filter((o) => seatHolds(c, o));
      if (narrowed.length < candidates.length) {
        clues.push(c);
        candidates = narrowed;
      }
    }
    if (candidates.length !== 1) continue;
    // 余分な証言を減らす(なくても答えがひとつに決まるものは消す)
    for (const c of shuffle(rng, [...clues])) {
      const rest = clues.filter((x) => x !== c);
      if (all.filter((o) => rest.every((x) => seatHolds(x, o))).length === 1) clues.splice(clues.indexOf(c), 1);
    }
    const shown = shuffle(rng, clues);
    const puzzle: SeatingPuzzle = { kind: "seating", people, clues: shown.map((c) => seatText(c, people)) };
    const check = (given: number | string) => {
      const o = String(given).split(",").map(Number);
      if (o.length !== n || new Set(o).size !== n || o.some((x) => !Number.isInteger(x) || x < 0 || x >= n)) return false;
      return shown.every((c) => seatHolds(c, o));
    };
    return { puzzle, answer: order.join(","), check, debug: { clues: shown } };
  }
  throw new Error("席次表の問題を作れませんでした");
}

export { seatHolds as _seatHolds, permutations as _permutations };

// ---------------- 時計塔の針 ----------------

const CLOCK_EVENTS = [
  "伯爵夫人が書斎に入った",
  "提督が葉巻を取りに席を立った",
  "楽団が休憩に入った",
  "庭の噴水が止まった",
  "給仕が悲鳴を聞いた",
  "大広間の灯りが消えた",
  "執事が金庫室の見回りをした",
  "裏口の鍵が開けられた",
  "厨房でグラスが割れた",
];
const CLOCK_FINAL = ["怪盗が窓から逃げた", "宝が消えているのが見つかった", "怪盗が金庫室に忍び込んだ"];

/** 0時からの分 → 「午後8時40分」 */
export function clockText(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h >= 12 ? "午後" : "午前"}${h12}時${m === 0 ? "ちょうど" : `${m}分`}`;
}

function durText(d: number): string {
  const h = Math.floor(d / 60);
  const m = d % 60;
  return h > 0 ? `${h}時間${m > 0 ? `${m}分` : ""}` : `${m}分`;
}

export function generateClock(rng: Rng, level: Level = 2): Generated<ClockPuzzle> {
  const hops = { 1: 1, 2: randInt(rng, 2, 3), 3: randInt(rng, 3, 4) }[level];
  const distractors = { 1: 0, 2: 1, 3: 2 }[level];
  const events = shuffle(rng, CLOCK_EVENTS);
  const final = pick(rng, CLOCK_FINAL);
  const chain = [...events.slice(0, hops), final];
  const base = 20 * 60 + randInt(rng, 0, 11) * 5; // 午後8時台
  const times = [base];
  const statements: string[] = [`${chain[0]}のは${clockText(base)}だった(執事の記録)`];
  for (let i = 1; i <= hops; i++) {
    // 難しいほど「前」や1時間を超える差が混ざる
    const backward = level > 1 && rng() < 0.4 && i > 1;
    const d = randInt(rng, 1, level === 3 ? 15 : 9) * 5;
    const t = times[i - 1] + (backward ? -d : d);
    times.push(t);
    statements.push(
      backward
        ? `${chain[i]}のは、${chain[i - 1]}${durText(d)}前のことだ`
        : rng() < 0.5 || level === 1
          ? `${chain[i]}のは、${chain[i - 1]}${durText(d)}後だった`
          : `${chain[i - 1]}のは、${chain[i]}${durText(d)}前だった`,
    );
  }
  // 関係のない証言(答えには使わない)
  for (let i = 0; i < distractors; i++) {
    const ev = events[hops + i];
    const ref = pick(rng, chain.slice(0, hops));
    statements.push(`${ev}のは、${ref}${durText(randInt(rng, 1, 8) * 5)}後だった`);
  }
  const answer = ((times[times.length - 1] % 720) + 720) % 720;
  return {
    puzzle: {
      kind: "clock",
      statements: level === 1 ? statements : shuffle(rng, statements),
      question: `${final}時刻に、時計の針を合わせよ`,
    },
    answer,
    check: (g) => ((Math.round(Number(g)) % 720) + 720) % 720 === answer,
  };
}

// ---------------- 怪盗の合言葉 ----------------

export function passwordFeedback(answer: number[], given: number[]): { hit: number; blow: number } {
  let hit = 0;
  let blow = 0;
  given.forEach((g, i) => {
    if (answer[i] === g) hit++;
    else if (answer.includes(g)) blow++;
  });
  return { hit, blow };
}

export function generatePassword(rng: Rng, level: Level = 2): Generated<PasswordPuzzle> {
  const [slots, colors] = { 1: [3, 5], 2: [4, 6], 3: [5, 7] }[level];
  const code = shuffle(
    rng,
    Array.from({ length: colors }, (_, i) => i),
  ).slice(0, slots);
  const parse = (g: number | string) => String(g).split("-").map(Number);
  return {
    puzzle: { kind: "password", slots, colors },
    answer: code.join("-"),
    feedback: (g) => passwordFeedback(code, parse(g)),
    wrongPenaltyMs: 3000, // 何度も試すゲームなので軽め
  };
}
