// ミニゲームの問題生成。正解はサーバー側にだけ残す。
import {
  type CameraPuzzle,
  type CameraQuestion,
  CAMERA_SPOTS,
  CAMERA_SPOT_LABEL,
  type CipherPuzzle,
  type FingerprintParams,
  type FingerprintPuzzle,
  type FootprintsPuzzle,
  type Guest,
  type Level,
  type MinigameKind,
  type Puzzle,
  type SafePuzzle,
  type ShoeKind,
  type TestimonyPuzzle,
} from "../../../shared/src/protocol";
import { generateClock, generatePassword, generateSeating, generateWiring } from "./minigames2";
import { generateGems, generateJigsaw, generateMissing, generateSpotDiff } from "./minigames3";
import { generatePerfume, generateShadow } from "./minigames4";
import { generateCoins, generateDance, generateSeal } from "./minigames5";
import { type Rng, pick, randInt, shuffle } from "./rng";

export interface Generated<P> {
  puzzle: P;
  /** 正解(CPUはこれを送る) */
  answer: number | string;
  /** 正解がいくつもありうるゲームの判定。省略時は answer と同じかどうか */
  check?: (given: number | string) => boolean;
  /** 不正解のたびに返すヒント(合言葉) */
  feedback?: (given: number | string) => { hit: number; blow: number };
  /** 不正解のペナルティ(省略時は部屋の設定) */
  wrongPenaltyMs?: number;
  /** 解いた人がもらう「現場の手がかり」(その夜の招待客のうち、怪盗ではないと分かった1人)。正解の内容から分かることなので、解くまでは送らない */
  scene?: { guestId: number; text: string };
}

// ---------------- 証言の食い違い ----------------

const ROOMS = ["大広間", "図書室", "温室", "食堂", "書斎", "バルコニー"];
const TIMES = ["21:00", "21:15", "21:30", "21:45"];

export type Fact =
  | { kind: "locked"; time: string; room: string }
  | { kind: "at"; time: string; person: string; room: string }
  | { kind: "alone"; time: string; person: string; room: string };

export interface Claim {
  speaker: string;
  time: string;
  room: string;
  people: string[]; // その時刻にその部屋にいたと主張される人(話し手を含む)
  text: string;
}

function factText(f: Fact): string {
  switch (f.kind) {
    case "locked":
      return `${f.time} ${f.room}は鍵がかかっていて、誰も入れなかった`;
    case "at":
      return `${f.time} ${f.person}は${f.room}にいた(複数の給仕が確認)`;
    case "alone":
      return `${f.time} ${f.room}には${f.person}ひとりしかいなかった`;
  }
}

function violates(c: Claim, f: Fact): boolean {
  if (c.time !== f.time) return false;
  switch (f.kind) {
    case "locked":
      return c.room === f.room;
    case "at":
      return c.people.includes(f.person) && c.room !== f.room;
    case "alone":
      // その部屋に別の人がいた、または本人が別の部屋にいた、という主張は矛盾
      return (c.room === f.room && c.people.some((p) => p !== f.person)) || (c.room !== f.room && c.people.includes(f.person));
  }
}

// 証言どうしの矛盾(同じ時刻に同じ人が別々の部屋にいる)
export function claimsConflict(a: Claim, b: Claim): boolean {
  return a.time === b.time && a.room !== b.room && a.people.some((p) => b.people.includes(p));
}

// 事実どうしが矛盾していないか(同じ時刻に同じ人が2か所、施錠中の部屋に人がいる、など)
function factsConsistent(facts: Fact[]): boolean {
  for (const f of facts) {
    if (f.kind === "locked") continue;
    const asClaim: Claim = { speaker: f.person, time: f.time, room: f.room, people: [f.person], text: "" };
    if (facts.some((g) => g !== f && violates(asClaim, g))) return false;
  }
  return true;
}

function makeClaim(rng: Rng, speaker: string, others: string[], time: string, room: string): Claim {
  if (rng() < 0.5 && others.length > 0) {
    const seen = pick(rng, others);
    return { speaker, time, room, people: [speaker, seen], text: `${time}ごろ、${room}で${seen}と話していました` };
  }
  const verbs = ["にいました", "で休んでいました", "で人を待っていました", "をのぞいてみました"];
  return { speaker, time, room, people: [speaker], text: `${time}ごろ、私は${room}${pick(rng, verbs)}` };
}

export function generateTestimony(
  rng: Rng,
  names: string[],
  level: Level = 2,
): Generated<TestimonyPuzzle> & { debug: { facts: Fact[]; claims: Claim[] } } {
  // 段階が上がるほど、証言と記録が増える
  const nStatements = { 1: 4, 2: 5, 3: 6 }[level];
  const nFacts = { 1: 3, 2: 3, 3: 4 }[level];
  for (let attempt = 0; attempt < 300; attempt++) {
    const cast = shuffle(rng, names).slice(0, nStatements);
    const facts: Fact[] = [];
    const usedTimeRoom = new Set<string>();
    while (facts.length < nFacts) {
      const time = pick(rng, TIMES);
      const room = pick(rng, ROOMS);
      if (usedTimeRoom.has(time + room)) continue;
      usedTimeRoom.add(time + room);
      const r = rng();
      if (r < 0.34) facts.push({ kind: "locked", time, room });
      else if (r < 0.67) facts.push({ kind: "at", time, person: pick(rng, cast), room });
      else facts.push({ kind: "alone", time, person: pick(rng, cast), room });
    }

    if (!factsConsistent(facts)) continue;

    // 矛盾する証言を1つ作る(どれかの事実を破る)
    const target = pick(rng, facts);
    let liar: Claim | null = null;
    for (let i = 0; i < 50 && !liar; i++) {
      const speaker = pick(rng, cast);
      const others = cast.filter((n) => n !== speaker);
      const room = target.kind === "at" ? pick(rng, ROOMS.filter((r) => r !== target.room)) : target.room;
      const c = makeClaim(rng, speaker, others, target.time, room);
      if (target.kind === "at" && !c.people.includes(target.person)) continue;
      if (violates(c, target)) liar = c;
    }
    if (!liar) continue;

    // 矛盾しない証言を残りの人数ぶん(話し手は重ならないように)
    const honest: Claim[] = [];
    const speakers = shuffle(rng, cast.filter((n) => n !== liar!.speaker));
    for (const speaker of speakers) {
      for (let i = 0; i < 50; i++) {
        const c = makeClaim(rng, speaker, cast.filter((n) => n !== speaker), pick(rng, TIMES), pick(rng, ROOMS));
        if (!facts.some((f) => violates(c, f)) && ![liar, ...honest].some((o) => claimsConflict(o, c))) {
          honest.push(c);
          break;
        }
      }
    }
    if (honest.length < nStatements - 1) continue;

    const statements = shuffle(rng, [liar, ...honest]);
    return {
      puzzle: {
        kind: "testimony",
        log: facts.map(factText),
        statements: statements.map((s) => ({ speaker: s.speaker, text: s.text })),
      },
      answer: statements.indexOf(liar),
      debug: { facts, claims: statements },
    };
  }
  throw new Error("証言の問題を作れませんでした");
}

// 生成した問題の検証用(テストで使う)
export { violates as _violates, factsConsistent as _factsConsistent };

// ---------------- 指紋照合 ----------------

function randomFingerprint(rng: Rng): FingerprintParams {
  const ridges = randInt(rng, 7, 10);
  const breaks = Array.from({ length: 4 }, () => ({ ridge: randInt(rng, 1, ridges - 1), angle: randInt(rng, 0, 23) * 15 }));
  return {
    pattern: pick(rng, ["whorl", "loop", "arch"] as const),
    cx: Math.round((rng() * 0.6 - 0.3) * 100) / 100,
    cy: Math.round((rng() * 0.6 - 0.3) * 100) / 100,
    ridges,
    tilt: randInt(rng, -20, 20),
    breaks,
  };
}

function mutate(rng: Rng, base: FingerprintParams, level: Level): FingerprintParams {
  const fp: FingerprintParams = structuredClone(base);
  // 1～2か所だけ変えて、よく見ないと分からない偽物にする(難しいほど違いが少ない)
  const changes = level === 1 ? 2 : level === 2 ? randInt(rng, 1, 2) : 1;
  for (let i = 0; i < changes; i++) {
    const r = rng();
    if (r < 0.45) {
      const b = pick(rng, fp.breaks);
      b.angle = (b.angle + pick(rng, [60, 90, 120, 180, 240])) % 360;
    } else if (r < 0.65) {
      const b = pick(rng, fp.breaks);
      b.ridge = b.ridge === 1 ? 2 : b.ridge - 1;
    } else if (r < 0.8) {
      fp.ridges += pick(rng, [-1, 1]);
      fp.breaks.forEach((b) => (b.ridge = Math.min(b.ridge, fp.ridges - 1)));
    } else if (r < 0.9) {
      fp.tilt += pick(rng, [-18, 18]);
    } else {
      fp.breaks.push({ ridge: randInt(rng, 1, fp.ridges - 1), angle: randInt(rng, 0, 23) * 15 });
    }
  }
  return fp;
}

export function generateFingerprint(rng: Rng, level: Level = 2, guests: Guest[] = [], culpritId?: number): Generated<FingerprintPuzzle> {
  const target = randomFingerprint(rng);
  const key = (f: FingerprintParams) => JSON.stringify(f);
  const decoys: FingerprintParams[] = [];
  const nDecoys = { 1: 3, 2: 5, 3: 7 }[level];
  while (decoys.length < nDecoys) {
    const d = mutate(rng, target, level);
    if (key(d) !== key(target) && !decoys.some((x) => key(x) === key(d))) decoys.push(d);
  }
  const candidates = shuffle(rng, [structuredClone(target), ...decoys]);
  const answer = candidates.findIndex((c) => key(c) === key(target));
  // 試合中は、候補の指紋に招待客の名前を付ける。現場のグラスの指紋(正解)は、怪盗ではない人のもの
  if (culpritId === undefined || guests.length < candidates.length) return { puzzle: { kind: "fingerprint", target, candidates }, answer };
  const innocent = pick(
    rng,
    guests.filter((g) => g.id !== culpritId),
  );
  const others = shuffle(
    rng,
    guests.filter((g) => g.id !== innocent.id),
  ).slice(0, candidates.length - 1);
  const owners = candidates.map((_, i) => (i === answer ? innocent.id : others.shift()!.id));
  return {
    puzzle: { kind: "fingerprint", target, candidates, owners },
    answer,
    scene: { guestId: innocent.id, text: `指紋照合: 現場のグラスの指紋は${innocent.name}のものだった。怪盗は手袋をしていたはずなので、${innocent.name}は怪盗ではない` },
  };
}

// ---------------- 暗号解読 ----------------

// 段階ごとの言葉(1: 短い, 2: 7～8文字, 3: 9文字以上)
const CIPHER_WORDS: Record<Level, { word: string; hint: string }[]> = {
  1: [
    { word: "MASK", hint: "私の〇〇〇〇は誰にも外せない" },
    { word: "GARDEN", hint: "〇〇〇〇〇〇の噴水で待つ" },
    { word: "CLOCK", hint: "時計塔の〇〇〇〇〇が十二を打ったら参上" },
    { word: "CANDLE", hint: "〇〇〇〇〇〇の火が消えたら参上" },
  ],
  2: [
    { word: "MIDNIGHT", hint: "〇〇〇〇〇〇〇〇の鐘とともに参上" },
    { word: "BALLROOM", hint: "〇〇〇〇〇〇〇〇の灯りが消えたら参上" },
    { word: "LIBRARY", hint: "〇〇〇〇〇〇〇の古時計の前に参上" },
    { word: "SAPPHIRE", hint: "〇〇〇〇〇〇〇〇はいただいていく" },
  ],
  3: [
    { word: "MOONLIGHT", hint: "今宵、〇〇〇〇〇〇〇〇〇の差すころに参上" },
    { word: "CHANDELIER", hint: "〇〇〇〇〇〇〇〇〇〇が揺れたら合図" },
    { word: "MASQUERADE", hint: "〇〇〇〇〇〇〇〇〇〇の夜、宝は消える" },
    { word: "STAIRCASE", hint: "〇〇〇〇〇〇〇〇〇の踊り場で待つ" },
  ],
};

const SYMBOLS = "♠♣♥♦★☆◆◇●○■□▲△▼▽♪♫☀☂☾✿❀✦✧♛♜♞⚓⚘".split("");

export function generateCipher(rng: Rng, level: Level = 2): Generated<CipherPuzzle> {
  const { word, hint } = pick(rng, CIPHER_WORDS[level]);
  const letters = [...new Set(word.split(""))];
  // 対応表の大きさ(難しいほど関係のない記号が増える)
  const tableSize = { 1: 12, 2: 16, 3: 20 }[level];
  const decoyLetters = shuffle(rng, "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").filter((l) => !letters.includes(l))).slice(
    0,
    Math.max(0, tableSize - letters.length),
  );
  const allLetters = [...letters, ...decoyLetters];
  const symbols = shuffle(rng, SYMBOLS).slice(0, allLetters.length);
  const map = new Map(allLetters.map((l, i) => [l, symbols[i]]));
  return {
    puzzle: {
      kind: "cipher",
      encoded: word.split("").map((l) => map.get(l)!),
      table: shuffle(
        rng,
        allLetters.map((l) => ({ symbol: map.get(l)!, letter: l })),
      ),
      hint,
    },
    answer: word,
  };
}

// ---------------- 防犯カメラの記憶 ----------------

/** 手に持てる品(SHADOW_ITEM_LABEL の番号): ティーポット・燭台・バイオリン・懐中時計・王冠・こうもり傘・鳥かご・シルクハット・砂時計・鍵 */
export const CAMERA_ITEMS = [0, 1, 2, 3, 5, 7, 9, 10, 14, 15];

/** 正解を含む4択を作り、[選択肢, 正解の番号] を返す */
function fourChoices<T>(rng: Rng, correct: T, pool: T[]): [T[], number] {
  const others = shuffle(
    rng,
    [...new Set(pool)].filter((x) => x !== correct),
  ).slice(0, 3);
  const options = shuffle(rng, [correct, ...others]);
  return [options, options.indexOf(correct)];
}

/** 段階ごとの映る人数・映る時間・質問数 */
export const CAMERA_LEVEL = {
  1: { people: 3, viewMs: 10_000, questions: 2 },
  2: { people: 4, viewMs: 9_000, questions: 2 },
  3: { people: 5, viewMs: 8_000, questions: 3 },
} as const;

export function generateCamera(rng: Rng, guests: Guest[], level: Level = 2, culpritId?: number): Generated<CameraPuzzle> {
  // 見取り図の目印はいつも同じ場所。難しいほど映る人が多く、映る時間が短く、質問が多い
  const conf = CAMERA_LEVEL[level];
  const spots = shuffle(rng, [...CAMERA_SPOTS]).slice(0, conf.people);
  // 映像は事件の時刻の大広間。そこに映っている人は怪盗ではない(怪盗は映らない)
  const people = shuffle(
    rng,
    guests.filter((g) => g.id !== culpritId),
  ).slice(0, conf.people);
  const items = shuffle(rng, CAMERA_ITEMS).slice(0, conf.people);
  // 見取り図の並び順にそろえる(左上から)
  const scene = spots
    .map((spot, i) => ({ spot, guestId: people[i].id, item: items[i] }))
    .sort((x, y) => CAMERA_SPOTS.indexOf(x.spot) - CAMERA_SPOTS.indexOf(y.spot));

  // 質問の型を選ぶ(同じ型は使わない)。どれも絵か見取り図で答える
  const kinds = shuffle(rng, ["who", "item", "whereGuest", "whereItem"] as const).slice(0, conf.questions);
  const used = new Set<number>();
  const questions: CameraQuestion[] = [];
  const answers: number[] = [];
  for (const kind of kinds) {
    const idx = pick(
      rng,
      scene.map((_, i) => i).filter((i) => !used.has(i)),
    );
    used.add(idx);
    const row = scene[idx];
    if (kind === "who") {
      // 映っていた人を優先して紛らわしくする
      const onScreen = shuffle(rng, scene.filter((r) => r !== row).map((r) => r.guestId));
      const rest = shuffle(rng, guests.map((g) => g.id).filter((id) => id !== row.guestId && !onScreen.includes(id)));
      const options = shuffle(rng, [row.guestId, ...[...onScreen, ...rest].slice(0, 3)]);
      const ans = options.indexOf(row.guestId);
      questions.push({ ask: "who", spot: row.spot, options });
      answers.push(ans);
    } else if (kind === "item") {
      const pool = [...items, ...shuffle(rng, CAMERA_ITEMS)];
      const [options, ans] = fourChoices(rng, row.item, pool);
      questions.push({ ask: "item", guestId: row.guestId, options });
      answers.push(ans);
    } else {
      const options = [...CAMERA_SPOTS];
      questions.push(
        kind === "whereGuest" ? { ask: "where", guestId: row.guestId, options } : { ask: "where", item: row.item, options },
      );
      answers.push(options.indexOf(row.spot));
    }
  }
  const answer = answers.join("-");
  // 解いた人には、映っていた1人のアリバイを手がかりとして渡す(試合中だけ)
  const seen = culpritId === undefined ? undefined : pick(rng, scene);
  const seenGuest = seen && guests.find((g) => g.id === seen.guestId);
  return {
    puzzle: { kind: "camera", scene, viewMs: conf.viewMs, questions },
    answer,
    ...(seen && seenGuest
      ? { scene: { guestId: seenGuest.id, text: `防犯カメラの記憶: 事件の時刻、${seenGuest.name}は大広間の${CAMERA_SPOT_LABEL[seen.spot]}のそばに映っていた(怪盗ではない)` } }
      : {}),
    // まちがえたときは、何問合っていたかだけ返す(どれが合っているかは言わない)
    feedback: (given) => {
      const g = String(given).split("-");
      return { hit: answers.filter((a, i) => String(a) === g[i]).length, blow: 0 };
    },
  };
}

// ---------------- 金庫破り ----------------

const DIAL = 40;

export function generateSafe(rng: Rng, level: Level = 2): Generated<SafePuzzle> {
  // にせの山の高さと雑音の強さ(難しいほど本物と見分けにくい)
  const [decoyLo, decoyHi] = { 1: [0.45, 0.5], 2: [0.65, 0.75], 3: [0.8, 0.88] }[level];
  const noiseMax = { 1: 0.08, 2: 0.12, 3: 0.16 }[level];
  const combo: number[] = [];
  while (combo.length < 3) {
    const n = randInt(rng, 0, DIAL - 1);
    if (!combo.includes(n)) combo.push(n);
  }
  const dist = (a: number, b: number) => Math.min(Math.abs(a - b), DIAL - Math.abs(a - b));
  const feel = combo.map((target) => {
    // 本物の山(1.0)と、少し低いにせの山(0.65～0.75)を置く
    let decoy = target;
    while (dist(decoy, target) < 8) decoy = randInt(rng, 0, DIAL - 1);
    const decoyPeak = decoyLo + rng() * (decoyHi - decoyLo);
    return Array.from({ length: DIAL }, (_, n) => {
      const real = [1, 0.55, 0.25][dist(n, target)] ?? 0;
      const fake = ([1, 0.5, 0.2][dist(n, decoy)] ?? 0) * decoyPeak;
      const noise = 0.04 + rng() * noiseMax;
      return Math.round(Math.max(real, fake, noise) * 100) / 100;
    });
  });
  return {
    puzzle: { kind: "safe", dialSize: DIAL, feel },
    answer: combo.join("-"),
    // まちがえたときは、前から何桁目まで合っていたかを返す(合っていた数字は残してやり直せる)
    feedback: (given) => {
      const g = String(given).split("-").map(Number);
      let hit = 0;
      while (hit < 3 && g[hit] === combo[hit]) hit++;
      return { hit, blow: 0 };
    },
  };
}

// ---------------- 足跡をたどれ ----------------

const MANSION_ROOMS = [
  "大広間", "図書室", "温室", "食堂", "書斎", "遊戯室", "音楽室", "厨房",
  "画廊", "寝室", "書庫", "礼拝堂", "応接間", "客間", "衣装部屋", "地下室",
];
const SHOES: ShoeKind[] = ["pointed", "heel", "boot", "slipper"];

export function generateFootprints(rng: Rng, level: Level = 2, guests: Guest[] = [], culpritId?: number): Generated<FootprintsPuzzle> {
  // 難しいほど館が広く、怪盗の道が長く、召使いの足跡が多い
  const [cols, rows] = { 1: [3, 3], 2: [4, 3], 3: [4, 4] }[level];
  const [pathMin, pathMax] = { 1: [3, 4], 2: [5, 7], 3: [7, 9] }[level];
  const nServants = { 1: 2, 2: 3, 3: 3 }[level];
  const [servMin, servMax] = { 1: [2, 3], 2: [3, 5], 3: [4, 6] }[level];
  const n = cols * rows;
  const neighbors = (r: number) => {
    const x = r % cols;
    const y = Math.floor(r / cols);
    const out: number[] = [];
    if (x > 0) out.push(r - 1);
    if (x < cols - 1) out.push(r + 1);
    if (y > 0) out.push(r - cols);
    if (y < rows - 1) out.push(r + cols);
    return out;
  };
  // 同じ部屋を2度通らない道
  const walk = (start: number, len: number): number[] => {
    const path = [start];
    while (path.length <= len) {
      const next = neighbors(path[path.length - 1]).filter((r) => !path.includes(r));
      if (next.length === 0) break;
      path.push(pick(rng, next));
    }
    return path;
  };

  for (let attempt = 0; attempt < 100; attempt++) {
    const crimeRoom = randInt(rng, 0, n - 1);
    const path = walk(crimeRoom, randInt(rng, pathMin, pathMax));
    if (path.length < pathMin + 1) continue;
    const [thiefShoe, ...rest] = shuffle(rng, SHOES);
    const otherShoes = rest.slice(0, nServants);
    const trails: FootprintsPuzzle["trails"] = [];
    for (let i = 0; i + 1 < path.length; i++) trails.push({ from: path[i], to: path[i + 1], shoe: thiefShoe });
    // 召使いたちの足跡(別の靴)を重ねて紛らわしくする
    for (const shoe of otherShoes) {
      const p = walk(randInt(rng, 0, n - 1), randInt(rng, servMin, servMax));
      for (let i = 0; i + 1 < p.length; i++) trails.push({ from: p[i], to: p[i + 1], shoe });
    }
    const rooms = shuffle(rng, MANSION_ROOMS).slice(0, n);
    const end = path[path.length - 1];
    // 靴跡の行き着いた部屋にいた招待客は、靴が違うので怪盗ではない(試合中だけ)
    const innocents = guests.filter((g) => g.id !== culpritId);
    const met = culpritId === undefined || innocents.length === 0 ? undefined : pick(rng, innocents);
    return {
      puzzle: {
        kind: "footprints",
        cols,
        rows,
        rooms,
        crimeRoom,
        thiefShoe,
        trails: shuffle(rng, trails),
      },
      answer: end,
      ...(met
        ? { scene: { guestId: met.id, text: `足跡をたどれ: 怪盗の靴跡は${rooms[end]}で途切れていた。そこにいた${met.name}は靴がちがう(怪盗ではない)` } }
        : {}),
    };
  }
  throw new Error("足跡の問題を作れませんでした");
}

/** ミニゲームの種類と段階から問題を作る */
/** culpritId を渡すと(試合中)、防犯カメラ・指紋照合・足跡をたどれにその夜の招待客が出て、解いた人に「現場の手がかり」が付く */
export function generatePuzzle(game: MinigameKind, rng: Rng, guests: Guest[], level: Level, culpritId?: number): Generated<Puzzle> {
  switch (game) {
    case "testimony":
      return generateTestimony(
        rng,
        guests.map((g) => g.name),
        level,
      );
    case "fingerprint":
      return generateFingerprint(rng, level, guests, culpritId);
    case "cipher":
      return generateCipher(rng, level);
    case "camera":
      return generateCamera(rng, guests, level, culpritId);
    case "safe":
      return generateSafe(rng, level);
    case "footprints":
      return generateFootprints(rng, level, guests, culpritId);
    case "wiring":
      return generateWiring(rng, level);
    case "seating":
      return generateSeating(
        rng,
        guests.map((g) => g.name),
        level,
      );
    case "clock":
      return generateClock(rng, level);
    case "password":
      return generatePassword(rng, level);
    case "spotdiff":
      return generateSpotDiff(rng, level);
    case "missing":
      return generateMissing(rng, level);
    case "gems":
      return generateGems(rng, level);
    case "jigsaw":
      return generateJigsaw(rng, level);
    case "shadow":
      return generateShadow(rng, level);
    case "perfume":
      return generatePerfume(rng, level);
    case "seal":
      return generateSeal(rng, level);
    case "dance":
      return generateDance(rng, level);
    case "coins":
      return generateCoins(rng, level);
  }
}

export function checkAnswer(expected: number | string, given: number | string): boolean {
  if (typeof expected === "number") return Number(given) === expected;
  return String(given).trim().toUpperCase().replace(/\s+/g, "") === expected;
}
