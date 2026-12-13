// ミニゲームの問題生成。正解はサーバー側にだけ残す。
import type { CipherPuzzle, FingerprintParams, FingerprintPuzzle, TestimonyPuzzle } from "../../../shared/src/protocol";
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

export function checkAnswer(expected: number | string, given: number | string): boolean {
  if (typeof expected === "number") return Number(given) === expected;
  return String(given).trim().toUpperCase().replace(/\s+/g, "") === expected;
}
