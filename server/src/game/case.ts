// 事件(招待客8人・犯人・盗品)の生成と、手がかりの作成
import {
  type Clue,
  type ClueKind,
  type Gloves,
  type Guest,
  type Height,
  type MaskColor,
  type Perfume,
  type Treasure,
  GLOVES_LABEL,
  MASK_LABEL,
  PERFUME_LABEL,
} from "../../../shared/src/protocol";
import { type Rng, pick, shuffle } from "./rng";

const GUEST_NAMES = [
  "紅薔薇の伯爵夫人",
  "白髭の老提督",
  "銀狐の画商",
  "眠たげな詩人",
  "双子の姉",
  "双子の弟",
  "仮面の楽団長",
  "遅れてきた令嬢",
  "古書蒐集家",
  "無口な庭師",
  "噂好きの男爵",
  "旅の占い師",
];

const TREASURE_NAMES = ["青い涙のサファイア", "月影の懐中時計", "女王の肖像画", "黄金の仮面"];

const MASKS: MaskColor[] = ["red", "blue", "gold", "green"];
const HEIGHTS: Height[] = ["tall", "short"];
const GLOVES: Gloves[] = ["white", "black"];
const PERFUMES: Perfume[] = ["rose", "jasmine", "none"];

export interface CaseFile {
  guests: Guest[];
  treasures: Treasure[];
  culpritId: number;
  treasureId: number;
}

export function generateCase(rng: Rng): CaseFile {
  // 特徴の組み合わせが重ならない8人を作る(全員を見分けられるように)
  const combos: Omit<Guest, "id" | "name">[] = [];
  for (const mask of MASKS)
    for (const height of HEIGHTS)
      for (const gloves of GLOVES)
        for (const perfume of PERFUMES) combos.push({ mask, height, gloves, perfume });
  const chosen = shuffle(rng, combos).slice(0, 8);
  const names = shuffle(rng, GUEST_NAMES).slice(0, 8);
  const guests: Guest[] = chosen.map((c, i) => ({ id: i, name: names[i], ...c }));
  const treasures: Treasure[] = TREASURE_NAMES.map((name, id) => ({ id, name }));
  return {
    guests,
    treasures,
    culpritId: Math.floor(rng() * guests.length),
    treasureId: Math.floor(rng() * treasures.length),
  };
}

// プレイヤーごとの「本当の手がかりで消せた候補」
export interface Knowledge {
  eliminatedGuests: Set<number>;
  eliminatedTreasures: Set<number>;
}

export function newKnowledge(): Knowledge {
  return { eliminatedGuests: new Set(), eliminatedTreasures: new Set() };
}

type Trait =
  | { key: "mask"; value: MaskColor }
  | { key: "height"; value: Height }
  | { key: "gloves"; value: Gloves }
  | { key: "perfume"; value: Perfume };

function allTraits(): Trait[] {
  return [
    ...MASKS.map((value) => ({ key: "mask", value }) as Trait),
    ...HEIGHTS.map((value) => ({ key: "height", value }) as Trait),
    ...GLOVES.map((value) => ({ key: "gloves", value }) as Trait),
    ...PERFUMES.map((value) => ({ key: "perfume", value }) as Trait),
  ];
}

function hasTrait(g: Guest, t: Trait): boolean {
  return g[t.key] === t.value;
}

function negativeTraitText(t: Trait, disguiseRound?: number): string {
  switch (t.key) {
    case "mask":
      return disguiseRound ? `捜査${disguiseRound}のとき、怪盗の仮面は${MASK_LABEL[t.value]}ではなかった` : `怪盗の仮面は${MASK_LABEL[t.value]}ではない`;
    case "height":
      return t.value === "tall" ? "怪盗は背が高くない" : "怪盗は背が低くない";
    case "gloves":
      return `怪盗は${GLOVES_LABEL[t.value]}をしていなかった`;
    case "perfume":
      return t.value === "none" ? "現場にはかすかに香水が残っていた(怪盗は香水をつけている)" : `現場に${PERFUME_LABEL[t.value]}の香りはなかった`;
  }
}

const WITNESS_COUNT = 1; // 目撃証言1回で消せる人数

const ALIBI_PLACES = ["大広間でワルツを踊っていた", "温室で給仕と話し込んでいた", "食堂で乾杯の音頭をとっていた", "バルコニーで月を眺めていた"];

function treasureClue(rng: Rng, c: CaseFile, k: Knowledge, round: number, kind: ClueKind): Clue | null {
  const remaining = c.treasures.filter((t) => t.id !== c.treasureId && !k.eliminatedTreasures.has(t.id));
  if (remaining.length === 0) return null;
  const t = pick(rng, remaining);
  k.eliminatedTreasures.add(t.id);
  return { kind, round, text: `盗まれたのは「${t.name}」ではない`, clearsTreasure: [t.id] };
}

/** opts.disguise: 変装ルール(仮面の色の手がかりは、その捜査のときの色の話になる) */
export function makeClue(rng: Rng, c: CaseFile, k: Knowledge, kind: ClueKind, round: number, opts: { disguise?: boolean } = {}): Clue {
  const remainingInnocents = c.guests.filter((g) => g.id !== c.culpritId && !k.eliminatedGuests.has(g.id));
  const culprit = c.guests[c.culpritId];

  if (kind === "decisive") {
    // 犯人が持たない特徴のうち、まだ消していない候補を2～3人消せるものを選ぶ(なければ一番多く消せるもの)
    const options = allTraits()
      .filter((t) => !hasTrait(culprit, t))
      .map((t) => ({ t, elim: remainingInnocents.filter((g) => hasTrait(g, t)) }))
      .filter((o) => o.elim.length > 0);
    const ideal = options.filter((o) => o.elim.length >= 2 && o.elim.length <= 3);
    const pool = ideal.length > 0 ? ideal : options.sort((a, b) => b.elim.length - a.elim.length).slice(0, 1);
    const lines: string[] = [];
    let clears: number[] = [];
    if (pool.length > 0) {
      const chosen = pick(rng, pool);
      chosen.elim.forEach((g) => k.eliminatedGuests.add(g.id));
      lines.push(negativeTraitText(chosen.t, opts.disguise ? round : undefined));
      clears = c.guests.filter((g) => hasTrait(g, chosen.t)).map((g) => g.id);
    }
    const tc = treasureClue(rng, c, k, round, kind);
    if (tc) lines.push(tc.text);
    if (lines.length === 0) lines.push("あなたの推理を裏づける新しい証拠は見つからなかった。もう答えは見えているはずだ");
    return { kind, round, text: lines.join("。"), clears, clearsTreasure: tc?.clearsTreasure };
  }

  if (kind === "witness") {
    if (remainingInnocents.length > 0) {
      const gs = shuffle(rng, remainingInnocents).slice(0, WITNESS_COUNT);
      gs.forEach((g) => k.eliminatedGuests.add(g.id));
      const who = gs.map((g) => g.name).join("と");
      return { kind, round, text: `事件の時刻、${who}は${pick(rng, ALIBI_PLACES)}(${gs.length > 1 ? "どちらも" : ""}怪盗ではない)`, clears: gs.map((g) => g.id) };
    }
    return treasureClue(rng, c, k, round, kind) ?? { kind, round, text: "目撃者たちの話は、これまでの推理と一致している" };
  }

  // うわさ話: 7割は本当、3割は犯人をかばう嘘
  if (rng() < 0.7 && remainingInnocents.length > 0) {
    const g = pick(rng, remainingInnocents);
    // うわさは確かではないので、消した扱いにはしない
    return { kind, round, text: `うわさでは、${g.name}にはアリバイがあるらしい`, clears: [g.id] };
  }
  return { kind, round, text: `うわさでは、${culprit.name}にはアリバイがあるらしい`, clears: [culprit.id] };
}

// 予告状: 怪盗が「これは盗まない」と匂わせる一文。全員に同じものを見せる(本当のこと)
const NOTICE_HINTS = [
  "石ころの涙など、わたしの好みではない",
  "時を盗んだところで、夜は止まらない",
  "額縁に収まった女王には興味がない",
  "顔を隠す仮面は、わたしのひとつで足りている",
];

export function makeNotice(rng: Rng, c: CaseFile): Clue {
  const others = c.treasures.filter((t) => t.id !== c.treasureId);
  const t = pick(rng, others);
  return {
    kind: "notice",
    round: 0,
    text: `今宵、招待客にまぎれ、ひとつの宝をいただきに参上する。ただし、${NOTICE_HINTS[t.id]}。 ── 怪盗`,
    clearsTreasure: [t.id],
  };
}

// 幕間の出来事: 試合の途中で全員に同じ「本当の」手がかりを出す。消えるのは1～2人
const EVENT_TEXTS: ((names: string) => string)[] = [
  (n) => `明かりが一瞬消えた。そのあいだも${n}は燭台の灯りの中にいた(怪盗ではない)`,
  (n) => `どこかで悲鳴が上がった。そのとき${n}は大広間で給仕と話していた(怪盗ではない)`,
  (n) => `楽団の演奏が突然止まった。${n}は最前列で拍手をしていた(怪盗ではない)`,
  (n) => `窓ガラスの割れる音がした。${n}は食堂で乾杯の最中だった(怪盗ではない)`,
];

export function makeEventClue(rng: Rng, c: CaseFile, round: number): Clue {
  const innocents = shuffle(rng, c.guests.filter((g) => g.id !== c.culpritId));
  const gs = innocents.slice(0, rng() < 0.5 ? 1 : 2);
  const names = gs.map((g) => g.name).join("と");
  return { kind: "event", round: round + 0.5, text: pick(rng, EVENT_TEXTS)(names), clears: gs.map((g) => g.id) };
}

/** 変装ルール: 捜査の前に仮面を付け替える。怪盗は必ず、ほかの客は swapRate の確率で別の色に変える */
export function changeMasks(rng: Rng, c: CaseFile, swapRate = 0.75) {
  for (const g of c.guests) {
    if (!g.maskHistory) g.maskHistory = [g.mask];
    if (g.id === c.culpritId || rng() < swapRate) g.mask = pick(rng, MASKS.filter((m) => m !== g.mask));
    g.maskHistory.push(g.mask);
  }
}

/** 変装ルール: 捜査1の色を記録し始める */
export function startMaskHistory(c: CaseFile) {
  for (const g of c.guests) g.maskHistory = [g.mask];
}
