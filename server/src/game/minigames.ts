// ミニゲームの問題生成。正解はサーバー側にだけ残す。
import {
  type CameraPuzzle,
  type CipherPuzzle,
  type FingerprintParams,
  type FingerprintPuzzle,
  type FootprintsPuzzle,
  type Guest,
  MASK_LABEL,
  type SafePuzzle,
  type ShoeKind,
  type TestimonyPuzzle,
} from "../../../shared/src/protocol";
import { type Rng, pick, randInt, shuffle } from "./rng";

export interface Generated<P> {
  puzzle: P;
  answer: number | string;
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
): Generated<TestimonyPuzzle> & { debug: { facts: Fact[]; claims: Claim[] } } {
  for (let attempt = 0; attempt < 200; attempt++) {
    const cast = shuffle(rng, names).slice(0, 5);
    const facts: Fact[] = [];
    const usedTimeRoom = new Set<string>();
    while (facts.length < 3) {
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

    // 矛盾しない証言を4つ(話し手は重ならないように)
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
    if (honest.length < 4) continue;

    const statements = shuffle(rng, [liar, ...honest.slice(0, 4)]);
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

function mutate(rng: Rng, base: FingerprintParams): FingerprintParams {
  const fp: FingerprintParams = structuredClone(base);
  // 1～2か所だけ変えて、よく見ないと分からない偽物にする
  const changes = randInt(rng, 1, 2);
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

export function generateFingerprint(rng: Rng): Generated<FingerprintPuzzle> {
  const target = randomFingerprint(rng);
  const key = (f: FingerprintParams) => JSON.stringify(f);
  const decoys: FingerprintParams[] = [];
  while (decoys.length < 5) {
    const d = mutate(rng, target);
    if (key(d) !== key(target) && !decoys.some((x) => key(x) === key(d))) decoys.push(d);
  }
  const candidates = shuffle(rng, [structuredClone(target), ...decoys]);
  return {
    puzzle: { kind: "fingerprint", target, candidates },
    answer: candidates.findIndex((c) => key(c) === key(target)),
  };
}

// ---------------- 暗号解読 ----------------

const CIPHER_WORDS: { word: string; hint: string }[] = [
  { word: "MOONLIGHT", hint: "今宵、〇〇〇〇〇〇〇〇〇の差すころに参上" },
  { word: "MIDNIGHT", hint: "〇〇〇〇〇〇〇〇の鐘とともに参上" },
  { word: "BALLROOM", hint: "〇〇〇〇〇〇〇〇の灯りが消えたら参上" },
  { word: "LIBRARY", hint: "〇〇〇〇〇〇〇の古時計の前に参上" },
  { word: "SAPPHIRE", hint: "〇〇〇〇〇〇〇〇はいただいていく" },
  { word: "CHANDELIER", hint: "〇〇〇〇〇〇〇〇〇〇が揺れたら合図" },
  { word: "GARDEN", hint: "〇〇〇〇〇〇の噴水で待つ" },
  { word: "MASK", hint: "私の〇〇〇〇は誰にも外せない" },
];

const SYMBOLS = "♠♣♥♦★☆◆◇●○■□▲△▼▽♪♫☀☂☾✿❀✦✧♛♜♞⚓⚘".split("");

export function generateCipher(rng: Rng): Generated<CipherPuzzle> {
  const { word, hint } = pick(rng, CIPHER_WORDS);
  const letters = [...new Set(word.split(""))];
  const decoyLetters = shuffle(rng, "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").filter((l) => !letters.includes(l))).slice(
    0,
    Math.max(0, 16 - letters.length),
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

const CAMERA_SPOTS = ["柱時計の前", "大階段", "暖炉のそば", "窓辺", "ピアノの横", "扉の前"];
const CAMERA_ITEMS = ["グラス", "扇子", "花束", "手紙", "ステッキ", "懐中時計"];

/** 正解を含む4択を作り、[選択肢, 正解の番号] を返す */
function fourChoices(rng: Rng, correct: string, pool: string[]): [string[], number] {
  const others = shuffle(
    rng,
    [...new Set(pool)].filter((x) => x !== correct),
  ).slice(0, 3);
  const options = shuffle(rng, [correct, ...others]);
  return [options, options.indexOf(correct)];
}

export function generateCamera(rng: Rng, guests: Guest[]): Generated<CameraPuzzle> {
  const spots = shuffle(rng, CAMERA_SPOTS).slice(0, 5);
  const people = shuffle(rng, guests).slice(0, 5);
  const items = shuffle(rng, CAMERA_ITEMS).slice(0, 5);
  const scene = spots.map((spot, i) => ({ spot, guestId: people[i].id, item: items[i] }));
  const allNames = guests.map((g) => g.name);

  // 質問の型を2つ選ぶ(同じ型は使わない)
  const kinds = shuffle(rng, ["who", "item", "mask"] as const).slice(0, 2);
  const used = new Set<number>();
  const questions: CameraPuzzle["questions"] = [];
  const answers: number[] = [];
  for (const kind of kinds) {
    const idx = pick(
      rng,
      scene.map((_, i) => i).filter((i) => !used.has(i)),
    );
    used.add(idx);
    const row = scene[idx];
    const g = guests.find((x) => x.id === row.guestId)!;
    let text: string;
    let opt: [string[], number];
    if (kind === "who") {
      text = `${row.spot}にいたのは誰?`;
      // 映っていた人を優先して紛らわしくする
      opt = fourChoices(rng, g.name, [...people.map((p) => p.name), ...allNames]);
    } else if (kind === "item") {
      text = `${g.name}が持っていた物は?`;
      opt = fourChoices(rng, row.item, [...items, ...CAMERA_ITEMS]);
    } else {
      text = `${row.item}を持っていた人物の仮面の色は?`;
      opt = fourChoices(rng, MASK_LABEL[g.mask], Object.values(MASK_LABEL));
    }
    questions.push({ text, options: opt[0] });
    answers.push(opt[1]);
  }
  return { puzzle: { kind: "camera", scene, viewMs: 8000, questions }, answer: answers.join("-") };
}

// ---------------- 金庫破り ----------------

const DIAL = 40;

export function generateSafe(rng: Rng): Generated<SafePuzzle> {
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
    const decoyPeak = 0.65 + rng() * 0.1;
    return Array.from({ length: DIAL }, (_, n) => {
      const real = [1, 0.55, 0.25][dist(n, target)] ?? 0;
      const fake = ([1, 0.5, 0.2][dist(n, decoy)] ?? 0) * decoyPeak;
      const noise = 0.04 + rng() * 0.12;
      return Math.round(Math.max(real, fake, noise) * 100) / 100;
    });
  });
  return { puzzle: { kind: "safe", dialSize: DIAL, feel }, answer: combo.join("-") };
}

// ---------------- 足跡をたどれ ----------------

const MANSION_ROOMS = ["大広間", "図書室", "温室", "食堂", "書斎", "遊戯室", "音楽室", "厨房", "画廊", "寝室", "書庫", "礼拝堂"];
const SHOES: ShoeKind[] = ["pointed", "heel", "boot", "slipper"];

export function generateFootprints(rng: Rng): Generated<FootprintsPuzzle> {
  const cols = 4;
  const rows = 3;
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
    const path = walk(crimeRoom, randInt(rng, 5, 7));
    if (path.length < 6) continue;
    const [thiefShoe, ...otherShoes] = shuffle(rng, SHOES);
    const trails: FootprintsPuzzle["trails"] = [];
    for (let i = 0; i + 1 < path.length; i++) trails.push({ from: path[i], to: path[i + 1], shoe: thiefShoe });
    // 召使いたちの足跡(別の靴)を重ねて紛らわしくする
    for (const shoe of otherShoes) {
      const p = walk(randInt(rng, 0, n - 1), randInt(rng, 3, 5));
      for (let i = 0; i + 1 < p.length; i++) trails.push({ from: p[i], to: p[i + 1], shoe });
    }
    return {
      puzzle: {
        kind: "footprints",
        cols,
        rows,
        rooms: shuffle(rng, MANSION_ROOMS),
        crimeRoom,
        thiefShoe,
        trails: shuffle(rng, trails),
      },
      answer: path[path.length - 1],
    };
  }
  throw new Error("足跡の問題を作れませんでした");
}

export function checkAnswer(expected: number | string, given: number | string): boolean {
  if (typeof expected === "number") return Number(given) === expected;
  return String(given).trim().toUpperCase().replace(/\s+/g, "") === expected;
}
