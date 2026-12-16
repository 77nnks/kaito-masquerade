import { describe, expect, it } from "vitest";
import type { ServerMsg } from "../../shared/src/protocol";
import {
  CARD_COUNTS,
  answerQuestion,
  changeMasks,
  generateCase,
  makeClue,
  makeEventClue,
  makeNotice,
  makeQuestions,
  newKnowledge,
  pickQuestion,
  startMaskHistory,
  traitQuestionMax,
} from "../src/game/case";
import {
  _permutations,
  _seatHolds,
  checkWiring,
  clockText,
  generateClock,
  generatePassword,
  generateSeating,
  generateWiring,
  passwordFeedback,
  poweredTiles,
  rotateMask,
} from "../src/game/minigames2";
import { SYMMETRIC_KINDS, _sameItem, checkJigsaw, gemKey, generateGems, generateJigsaw, generateMissing, generateSpotDiff } from "../src/game/minigames3";
import { ALL_MINIGAMES, BRIEFING_MAX_MS, COUNTDOWN_MS, EASY_START, LAST_SPURT_MS, TEXT_MINIGAMES, pickRounds } from "../src/game/game";
import { Game, type Timings } from "../src/game/game";
import {
  _factsConsistent,
  _violates,
  checkAnswer,
  claimsConflict,
  generateCamera,
  generateCipher,
  generateFingerprint,
  generateFootprints,
  generateSafe,
  generateTestimony,
} from "../src/game/minigames";
import { CAMERA_SPOTS, MASK_LABEL } from "../../shared/src/protocol";
import { seededRng } from "../src/game/rng";
import { generatePerfume, generateShadow, mixPerfume, perfumeRatioKey } from "../src/game/minigames4";

describe("事件の生成", () => {
  it("招待客8人は特徴の組み合わせがすべて異なる", () => {
    for (let s = 0; s < 50; s++) {
      const c = generateCase(seededRng(s));
      expect(c.guests).toHaveLength(8);
      const keys = new Set(c.guests.map((g) => `${g.mask}${g.height}${g.gloves}${g.perfume}`));
      expect(keys.size).toBe(8);
      expect(c.culpritId).toBeGreaterThanOrEqual(0);
      expect(c.culpritId).toBeLessThan(8);
    }
  });

  it("決定的証拠と目撃証言は犯人を消さない", () => {
    for (let s = 0; s < 200; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      const k = newKnowledge();
      for (let r = 1; r <= 4; r++) {
        makeClue(rng, c, k, r % 2 ? "decisive" : "witness", r);
        expect(k.eliminatedGuests.has(c.culpritId)).toBe(false);
        expect(k.eliminatedTreasures.has(c.treasureId)).toBe(false);
      }
    }
  });

  it("手帳に反映する clears は犯人・盗品を含まず、文章で消える相手と一致する", () => {
    for (let s = 0; s < 200; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      const k = newKnowledge();
      const all = new Set<number>();
      for (let r = 1; r <= 4; r++) {
        const clue = makeClue(rng, c, k, r % 2 ? "decisive" : "witness", r);
        expect(clue.clears ?? []).not.toContain(c.culpritId);
        expect(clue.clearsTreasure ?? []).not.toContain(c.treasureId);
        (clue.clears ?? []).forEach((id) => all.add(id));
      }
      // 手がかりで消える相手は、少なくともサーバーが「消えた」と数えた人を全部含む
      k.eliminatedGuests.forEach((id) => expect(all.has(id)).toBe(true));
    }
  });

  it("予告状は盗品以外の品を1つだけ外す", () => {
    for (let s = 0; s < 200; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      const n = makeNotice(rng, c);
      expect(n.clearsTreasure).toHaveLength(1);
      expect(n.clearsTreasure).not.toContain(c.treasureId);
      expect(n.text).toContain("ただし、");
    }
  });

  it("幕間の出来事は犯人以外の1～2人を消す", () => {
    for (let s = 0; s < 200; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      const e = makeEventClue(rng, c, 2);
      expect(e.clears!.length).toBeGreaterThanOrEqual(1);
      expect(e.clears!.length).toBeLessThanOrEqual(2);
      expect(e.clears).not.toContain(c.culpritId);
      expect(e.round).toBe(2.5);
    }
  });

  it("決定的証拠は候補を1人以上減らす", () => {
    for (let s = 0; s < 100; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      const k = newKnowledge();
      makeClue(rng, c, k, "decisive", 1);
      expect(k.eliminatedGuests.size).toBeGreaterThanOrEqual(1);
      expect(k.eliminatedGuests.size).toBeLessThanOrEqual(7); // 3～4人を狙う。組み合わせ次第でずれる
    }
  });
});

describe("手がかりのバランス(4ラウンド)", () => {
  // 調整の目安: 3勝ならほぼ絞り込める、1勝なら2～3人、全敗なら運まかせ
  const run = (kinds: ("decisive" | "witness")[]) => {
    let left = 0;
    let solved = 0;
    const N = 1000;
    for (let s = 0; s < N; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      const k = newKnowledge();
      kinds.forEach((kd, i) => makeClue(rng, c, k, kd, i + 1));
      left += 8 - k.eliminatedGuests.size;
      if (k.eliminatedGuests.size === 7) solved++;
    }
    return { left: left / N, solvedRate: solved / N };
  };
  it("3勝すれば9割以上1人に絞れる", () => expect(run(["decisive", "decisive", "decisive", "witness"]).solvedRate).toBeGreaterThan(0.9));
  it("2勝なら半分以上絞れる", () => {
    const r = run(["decisive", "decisive", "witness", "witness"]).solvedRate;
    expect(r).toBeGreaterThan(0.5);
    expect(r).toBeLessThan(0.85);
  });
  it("1勝は2～3人残る", () => {
    const r = run(["decisive", "witness", "witness", "witness"]);
    expect(r.left).toBeGreaterThan(2);
    expect(r.left).toBeLessThan(3.2);
  });
  it("全敗は4人残る", () => expect(run(["witness", "witness", "witness", "witness"]).left).toBeGreaterThanOrEqual(4));
});

describe("質問カード", () => {
  it("1位は特徴の質問、2位以下はアリバイの質問。答えで怪盗は消えず、手帳の clears と知識が一致する", () => {
    for (let s = 0; s < 300; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      const k = newKnowledge();
      for (let r = 1; r <= 4; r++) {
        const tier = r % 2 ? "decisive" : "witness";
        const qs = makeQuestions(rng, c, k, tier, tier === "decisive" ? 3 : 2);
        if (qs.length === 0) break;
        const left = c.guests.filter((g) => !k.eliminatedGuests.has(g.id));
        if (tier === "witness") expect(qs.every((q) => q.type === "alibi")).toBe(true);
        for (const q of qs) {
          if (q.type === "alibi") expect(left.some((g) => g.id === q.guestId)).toBe(true);
          else {
            // ひと目で半分に割れる質問は出さない(当てはまる候補は少数だけ)
            const yes = left.filter((g) => g[q.trait.key] === q.trait.value).length;
            expect(yes).toBeGreaterThan(0);
            expect(yes).toBeLessThanOrEqual(traitQuestionMax(left.length));
          }
        }
        const clue = answerQuestion(rng, c, k, qs[0], tier, r);
        expect(clue.text).toMatch(/^質問「/);
        expect(clue.clears ?? []).not.toContain(c.culpritId);
        for (const id of clue.clears ?? []) expect(k.eliminatedGuests.has(id)).toBe(true);
        expect(k.eliminatedGuests.has(c.culpritId)).toBe(false);
        expect(k.eliminatedTreasures.has(c.treasureId)).toBe(false);
        if (tier === "decisive") expect(clue.clearsTreasure?.length ?? 0).toBeLessThanOrEqual(1);
      }
    }
  });

  it("怪盗のアリバイは必ず「はっきりしない」になり、誰も消えない", () => {
    for (let s = 0; s < 100; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      const k = newKnowledge();
      const clue = answerQuestion(rng, c, k, { type: "alibi", guestId: c.culpritId }, "witness", 1);
      expect(clue.text).toContain("はっきりしなかった");
      expect(clue.clears).toEqual([]);
      expect(k.eliminatedGuests.size).toBe(0);
    }
  });

  // 調整の目安: うまい質問を選ぶと、3勝でほぼ絞れ、1勝で2～3人残る。適当に選ぶより確かに強い
  const run = (ranks: number[], skill: number) => {
    let left = 0;
    let solved = 0;
    const N = 1000;
    for (let s = 0; s < N; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      const k = newKnowledge();
      ranks.forEach((rank, i) => {
        const kind = rank === 0 ? "decisive" : "witness";
        const qs = makeQuestions(rng, c, k, kind, CARD_COUNTS[Math.min(rank, 2)]);
        if (qs.length === 0) makeClue(rng, c, k, kind, i + 1);
        else answerQuestion(rng, c, k, qs[pickQuestion(rng, c, k, qs, skill)], kind, i + 1);
      });
      left += 8 - k.eliminatedGuests.size;
      if (k.eliminatedGuests.size === 7) solved++;
    }
    return { left: left / N, solvedRate: solved / N };
  };
  it("3勝してうまく選べば8割以上1人に絞れる", () => expect(run([0, 0, 0, 1], 1).solvedRate).toBeGreaterThan(0.8));
  it("2勝なら半分ほど絞れる", () => {
    const r = run([0, 0, 1, 1], 1).solvedRate;
    expect(r).toBeGreaterThan(0.4);
    expect(r).toBeLessThan(0.75);
  });
  it("1勝は2～3人残る", () => {
    const r = run([0, 1, 1, 1], 1).left;
    expect(r).toBeGreaterThan(2);
    expect(r).toBeLessThan(3.2);
  });
  it("全敗(2位ばかり)は4～5人残る", () => {
    const r = run([1, 1, 1, 1], 1).left;
    expect(r).toBeGreaterThanOrEqual(4);
    expect(r).toBeLessThan(5.5);
  });
  it("よく考えて選ぶほうが、適当に選ぶより絞れる", () => expect(run([0, 0, 1, 1], 1).left).toBeLessThan(run([0, 0, 1, 1], 0).left - 0.2));
});

describe("ミニゲームの問題", () => {
  it("証言の食い違い: 正解の1文だけが記録と矛盾する", () => {
    for (let s = 0; s < 200; s++) {
      const rng = seededRng(s);
      const names = generateCase(rng).guests.map((g) => g.name);
      const { puzzle, answer, debug } = generateTestimony(rng, names);
      expect(puzzle.statements).toHaveLength(5);
      expect(puzzle.log.length).toBe(3);
      expect(_factsConsistent(debug.facts)).toBe(true);
      const contradicting = debug.claims
        .map((c, i) => (debug.facts.some((f) => _violates(c, f)) ? i : -1))
        .filter((i) => i >= 0);
      expect(contradicting).toEqual([answer]);
      // 証言どうしは食い違わない(記録と照らして初めて嘘が分かる)
      for (const x of debug.claims) for (const y of debug.claims) expect(claimsConflict(x, y)).toBe(false);
    }
  });

  it("指紋照合: 正解はひとつだけ、偽物はすべて異なる", () => {
    for (let s = 0; s < 200; s++) {
      const { puzzle, answer } = generateFingerprint(seededRng(s));
      const keys = puzzle.candidates.map((c) => JSON.stringify(c));
      expect(new Set(keys).size).toBe(6);
      expect(keys.filter((k) => k === JSON.stringify(puzzle.target))).toHaveLength(1);
      expect(keys[answer as number]).toBe(JSON.stringify(puzzle.target));
    }
  });

  it("暗号解読: 対応表で正解の単語に戻せる", () => {
    for (let s = 0; s < 100; s++) {
      const { puzzle, answer } = generateCipher(seededRng(s));
      const map = new Map(puzzle.table.map((r) => [r.symbol, r.letter]));
      expect(puzzle.encoded.map((x) => map.get(x)).join("")).toBe(answer);
      expect(new Set(puzzle.table.map((r) => r.symbol)).size).toBe(puzzle.table.length);
      expect(checkAnswer(answer, ` ${String(answer).toLowerCase()} `)).toBe(true);
    }
  });
});

describe("追加のミニゲーム", () => {
  it("防犯カメラ: 正解の選択肢が映像の内容と一致する", () => {
    for (let s = 0; s < 200; s++) {
      const rng = seededRng(s);
      const guests = generateCase(rng).guests;
      const { puzzle, answer, feedback } = generateCamera(rng, guests);
      expect(puzzle.scene).toHaveLength(4);
      // 目印は見取り図の並び順、人物も品も重ならない
      const order = puzzle.scene.map((r) => CAMERA_SPOTS.indexOf(r.spot));
      expect(order).toEqual([...order].sort((x, y) => x - y));
      expect(new Set(puzzle.scene.map((r) => r.item)).size).toBe(4);
      const picks = String(answer).split("-").map(Number);
      expect(picks).toHaveLength(2);
      puzzle.questions.forEach((q, i) => {
        expect(new Set<unknown>(q.options).size).toBe(q.options.length);
        if (q.ask === "who") {
          expect(q.options).toHaveLength(4);
          expect(q.options[picks[i]]).toBe(puzzle.scene.find((r) => r.spot === q.spot)!.guestId);
        } else if (q.ask === "item") {
          expect(q.options).toHaveLength(4);
          expect(q.options[picks[i]]).toBe(puzzle.scene.find((r) => r.guestId === q.guestId)!.item);
        } else {
          expect(q.options).toEqual([...CAMERA_SPOTS]);
          const row = puzzle.scene.find((r) => (q.guestId !== undefined ? r.guestId === q.guestId : r.item === q.item))!;
          expect(q.options[picks[i]]).toBe(row.spot);
        }
      });
      // まちがえたときは合っていた数だけ返す
      expect(feedback!(answer).hit).toBe(2);
      expect(feedback!(picks.map((x, i) => (i === 0 ? x + 1 : x)).join("-")).hit).toBe(1);
    }
  });

  it("金庫破り: まちがえたときは前から合っていた桁数を返す", () => {
    const { answer, feedback } = generateSafe(seededRng(1));
    const c = String(answer).split("-").map(Number);
    const other = (n: number) => (n + 1) % 40;
    expect(feedback!(`${other(c[0])}-${c[1]}-${c[2]}`).hit).toBe(0);
    expect(feedback!(`${c[0]}-${other(c[1])}-${c[2]}`).hit).toBe(1);
    expect(feedback!(`${c[0]}-${c[1]}-${other(c[2])}`).hit).toBe(2);
  });

  it("金庫破り: 手応えが一番強い目盛りが正解の数字", () => {
    for (let s = 0; s < 200; s++) {
      const { puzzle, answer } = generateSafe(seededRng(s));
      const combo = String(answer).split("-").map(Number);
      puzzle.feel.forEach((row, i) => {
        expect(row).toHaveLength(puzzle.dialSize);
        expect(row[combo[i]]).toBe(1);
        expect(row.filter((v) => v === 1)).toHaveLength(1);
      });
    }
  });

  it("足跡をたどれ: 現場から怪盗の靴跡を一本道でたどると正解の部屋に着く", () => {
    for (let s = 0; s < 200; s++) {
      const { puzzle, answer } = generateFootprints(seededRng(s));
      const thief = puzzle.trails.filter((t) => t.shoe === puzzle.thiefShoe);
      let room = puzzle.crimeRoom;
      const seen = new Set([room]);
      for (;;) {
        const out = thief.filter((t) => t.from === room);
        expect(out.length).toBeLessThanOrEqual(1);
        if (out.length === 0) break;
        room = out[0].to;
        expect(seen.has(room)).toBe(false);
        seen.add(room);
      }
      expect(room).toBe(answer);
      expect(seen.size).toBeGreaterThanOrEqual(6);
    }
  });
});

describe("難しさの段階", () => {
  const LEVELS = [1, 2, 3] as const;

  it("証言の食い違い: 段階が上がると証言と記録が増え、矛盾はひとつだけ", () => {
    for (const level of LEVELS) {
      for (let s = 0; s < 100; s++) {
        const rng = seededRng(s);
        const names = generateCase(rng).guests.map((g) => g.name);
        const { puzzle, answer, debug } = generateTestimony(rng, names, level);
        expect(puzzle.statements).toHaveLength({ 1: 4, 2: 5, 3: 6 }[level]);
        expect(puzzle.log).toHaveLength({ 1: 3, 2: 3, 3: 4 }[level]);
        const contradicting = debug.claims.map((c, i) => (debug.facts.some((f) => _violates(c, f)) ? i : -1)).filter((i) => i >= 0);
        expect(contradicting).toEqual([answer]);
        for (const x of debug.claims) for (const y of debug.claims) expect(claimsConflict(x, y)).toBe(false);
      }
    }
  });

  it("指紋照合: 段階ごとに候補が4/6/8枚になり、正解はひとつ", () => {
    for (const level of LEVELS) {
      for (let s = 0; s < 100; s++) {
        const { puzzle, answer } = generateFingerprint(seededRng(s), level);
        const keys = puzzle.candidates.map((c) => JSON.stringify(c));
        expect(new Set(keys).size).toBe({ 1: 4, 2: 6, 3: 8 }[level]);
        expect(keys.filter((k) => k === JSON.stringify(puzzle.target))).toHaveLength(1);
        expect(keys[answer as number]).toBe(JSON.stringify(puzzle.target));
      }
    }
  });

  it("暗号解読: 段階ごとに単語が長く、対応表が大きくなる", () => {
    for (const level of LEVELS) {
      for (let s = 0; s < 60; s++) {
        const { puzzle, answer } = generateCipher(seededRng(s), level);
        const map = new Map(puzzle.table.map((r) => [r.symbol, r.letter]));
        expect(puzzle.encoded.map((x) => map.get(x)).join("")).toBe(answer);
        expect(puzzle.table).toHaveLength({ 1: 12, 2: 16, 3: 20 }[level]);
        const len = String(answer).length;
        if (level === 1) expect(len).toBeLessThanOrEqual(6);
        if (level === 2) expect(len).toBeGreaterThanOrEqual(7);
        if (level === 3) expect(len).toBeGreaterThanOrEqual(9);
      }
    }
  });

  it("防犯カメラ: 段階ごとに映る人数・時間・質問数が変わる", () => {
    for (const level of LEVELS) {
      for (let s = 0; s < 60; s++) {
        const rng = seededRng(s);
        const guests = generateCase(rng).guests;
        const { puzzle, answer } = generateCamera(rng, guests, level);
        expect(puzzle.scene).toHaveLength({ 1: 3, 2: 4, 3: 5 }[level]);
        expect(puzzle.viewMs).toBe({ 1: 10_000, 2: 9_000, 3: 8_000 }[level]);
        expect(puzzle.questions).toHaveLength(level === 3 ? 3 : 2);
        expect(String(answer).split("-")).toHaveLength(puzzle.questions.length);
        expect(new Set(puzzle.scene.map((r) => r.guestId)).size).toBe(puzzle.scene.length);
      }
    }
  });

  it("金庫破り: どの段階でも本物の山だけが1.0、にせの山は段階が上がるほど高い", () => {
    for (const level of LEVELS) {
      let maxDecoy = 0;
      for (let s = 0; s < 100; s++) {
        const { puzzle, answer } = generateSafe(seededRng(s), level);
        const combo = String(answer).split("-").map(Number);
        puzzle.feel.forEach((row, i) => {
          expect(row[combo[i]]).toBe(1);
          expect(row.filter((v) => v === 1)).toHaveLength(1);
          maxDecoy = Math.max(maxDecoy, ...row.filter((v) => v < 1));
        });
      }
      expect(maxDecoy).toBeLessThanOrEqual({ 1: 0.56, 2: 0.76, 3: 0.89 }[level]);
      if (level === 3) expect(maxDecoy).toBeGreaterThan(0.8);
    }
  });

  it("足跡をたどれ: 段階ごとに館が広くなり、道は一本道のまま", () => {
    for (const level of LEVELS) {
      for (let s = 0; s < 100; s++) {
        const { puzzle, answer } = generateFootprints(seededRng(s), level);
        const [cols, rows] = { 1: [3, 3], 2: [4, 3], 3: [4, 4] }[level];
        expect([puzzle.cols, puzzle.rows]).toEqual([cols, rows]);
        expect(puzzle.rooms).toHaveLength(cols * rows);
        expect(new Set(puzzle.rooms).size).toBe(cols * rows);
        const thief = puzzle.trails.filter((t) => t.shoe === puzzle.thiefShoe);
        let room = puzzle.crimeRoom;
        const seen = new Set([room]);
        for (;;) {
          const out = thief.filter((t) => t.from === room);
          expect(out.length).toBeLessThanOrEqual(1);
          if (out.length === 0) break;
          room = out[0].to;
          seen.add(room);
        }
        expect(room).toBe(answer);
        expect(seen.size).toBeGreaterThanOrEqual({ 1: 4, 2: 6, 3: 8 }[level]);
      }
    }
  });
});

describe("新しいミニゲーム", () => {
  const LEVELS = [1, 2, 3] as const;

  it("配電盤: 答えどおりに回すと全部のランプが点き、最初は点いていない", () => {
    expect(rotateMask(1, 1)).toBe(2); // 北 → 東
    expect(rotateMask(8, 1)).toBe(1); // 西 → 北
    expect(rotateMask(5, -1)).toBe(10);
    for (const level of LEVELS) {
      for (let s = 0; s < 100; s++) {
        const { puzzle, answer, check } = generateWiring(seededRng(s), level);
        expect(puzzle.tiles).toHaveLength(puzzle.cols * puzzle.rows);
        expect(puzzle.lamps.length).toBe({ 1: 2, 2: 3, 3: 4 }[level]);
        expect(puzzle.lamps).not.toContain(puzzle.source);
        expect(check!(answer)).toBe(true);
        expect(check!(puzzle.tiles.map(() => 0).join(","))).toBe(false);
        expect(check!("WRONG")).toBe(false);
        // 答えで回すと、木なので全タイルに電気が届く
        const rot = String(answer).split(",").map(Number);
        const lit = poweredTiles(puzzle.cols, puzzle.rows, puzzle.tiles.map((m, i) => rotateMask(m, rot[i])), puzzle.source);
        expect(lit.size).toBe(puzzle.tiles.length);
      }
    }
  });

  it("配電盤: 4回まわしても同じ、別の回し方でもつながれば正解", () => {
    const { puzzle, answer } = generateWiring(seededRng(7), 2);
    const plus4 = String(answer)
      .split(",")
      .map((r) => Number(r) + 4)
      .join(",");
    expect(checkWiring(puzzle, plus4)).toBe(true);
  });

  it("席次表: 証言を満たす並びはひとつだけで、余分な証言はない", () => {
    for (const level of LEVELS) {
      for (let s = 0; s < 60; s++) {
        const rng = seededRng(s);
        const names = generateCase(rng).guests.map((g) => g.name);
        const { puzzle, answer, check, debug } = generateSeating(rng, names, level);
        const n = { 1: 4, 2: 5, 3: 6 }[level];
        expect(puzzle.people).toHaveLength(n);
        expect(puzzle.clues).toHaveLength(debug.clues.length);
        const all = _permutations(n);
        const fits = all.filter((o) => debug.clues.every((c) => _seatHolds(c, o)));
        expect(fits.map((o) => o.join(","))).toEqual([answer]);
        expect(check!(answer)).toBe(true);
        expect(check!("0,0,0,0")).toBe(false);
        // どの証言を消しても答えがひとつに決まらなくなる
        for (const c of debug.clues) {
          const rest = debug.clues.filter((x) => x !== c);
          expect(all.filter((o) => rest.every((x) => _seatHolds(x, o))).length).toBeGreaterThan(1);
        }
        if (level === 3) expect(debug.clues.some((c) => c.k === "fixed")).toBe(false);
      }
    }
  });

  it("時計塔: 正解は5分刻みで、12時間ずれても同じ時刻とみなす", () => {
    expect(clockText(20 * 60 + 40)).toBe("午後8時40分");
    expect(clockText(21 * 60)).toBe("午後9時ちょうど");
    for (const level of LEVELS) {
      for (let s = 0; s < 100; s++) {
        const { puzzle, answer, check } = generateClock(seededRng(s), level);
        expect(Number(answer) % 5).toBe(0);
        expect(Number(answer)).toBeGreaterThanOrEqual(0);
        expect(Number(answer)).toBeLessThan(720);
        expect(check!(answer)).toBe(true);
        expect(check!(Number(answer) + 720)).toBe(true);
        expect(check!(Number(answer) + 5)).toBe(false);
        expect(puzzle.statements.length).toBeGreaterThanOrEqual(level === 1 ? 2 : 3);
        expect(puzzle.statements.some((t) => /午後\d+時/.test(t))).toBe(true);
      }
    }
  });

  it("時計塔: 証言を順にたどると答えの時刻になる(書かれた文から計算)", () => {
    for (let s = 0; s < 200; s++) {
      const { puzzle, answer } = generateClock(seededRng(s), 3);
      const toMin = (t: string) => {
        const m = t.match(/(\d+)時間(?:(\d+)分)?|(\d+)分/)!;
        return m[1] ? Number(m[1]) * 60 + Number(m[2] ?? 0) : Number(m[3]);
      };
      // 起点の時刻
      const baseLine = puzzle.statements.find((t) => t.includes("執事の記録"))!;
      const bm = baseLine.match(/^(.+)のは午後(\d+)時(ちょうど|(\d+)分)/)!;
      const known = new Map<string, number>([[bm[1], (Number(bm[2]) % 12) * 60 + (bm[4] ? Number(bm[4]) : 0)]]);
      // 何度か回して、分かる時刻を広げる
      for (let k = 0; k < 6; k++) {
        for (const t of puzzle.statements) {
          let m = t.match(/^(.+)のは、(.+?)(\d+時間(?:\d+分)?|\d+分)(後だった|前のことだ|前だった)$/);
          if (!m) continue;
          const [, x, y, dur, kind] = m;
          const d = toMin(dur);
          if (kind === "後だった") {
            if (known.has(y) && !known.has(x)) known.set(x, known.get(y)! + d);
          } else if (kind === "前のことだ") {
            if (known.has(y) && !known.has(x)) known.set(x, known.get(y)! - d);
          } else {
            // x は y の d分前 → y = x + d
            if (known.has(x) && !known.has(y)) known.set(y, known.get(x)! + d);
          }
        }
      }
      const finalName = puzzle.question.replace(/時刻に、時計の針を合わせよ$/, "");
      expect(((known.get(finalName)! % 720) + 720) % 720).toBe(answer);
    }
  });

  it("合言葉: 色は重ならず、ヒントの数が正しい", () => {
    expect(passwordFeedback([0, 1, 2, 3], [0, 2, 1, 5])).toEqual({ hit: 1, blow: 2 });
    expect(passwordFeedback([0, 1, 2], [0, 1, 2])).toEqual({ hit: 3, blow: 0 });
    for (const level of LEVELS) {
      for (let s = 0; s < 50; s++) {
        const { puzzle, answer, feedback, wrongPenaltyMs } = generatePassword(seededRng(s), level);
        const code = String(answer).split("-").map(Number);
        expect(code).toHaveLength(puzzle.slots);
        expect(new Set(code).size).toBe(puzzle.slots);
        expect(code.every((c) => c >= 0 && c < puzzle.colors)).toBe(true);
        expect(feedback!(answer)).toEqual({ hit: puzzle.slots, blow: 0 });
        expect(wrongPenaltyMs).toBeUndefined(); // 罰はほかと同じ5秒
      }
    }
  });
});

describe("絵で解くミニゲーム", () => {
  const LEVELS = [1, 2, 3] as const;

  it("間違い探し: 前後で違う場所の数と答えが一致する", () => {
    for (const level of LEVELS) {
      for (let s = 0; s < 100; s++) {
        const { puzzle, answer, check } = generateSpotDiff(seededRng(s), level);
        const diff = puzzle.before.map((b, i) => (_sameItem(b, puzzle.after[i]) ? -1 : i)).filter((i) => i >= 0);
        expect(diff).toHaveLength(puzzle.count);
        expect(diff.join(",")).toBe(answer);
        expect(puzzle.before).toHaveLength(puzzle.cols * puzzle.rows);
        // 順番がばらばらでも正解
        expect(check!([...diff].reverse().join(","))).toBe(true);
        expect(check!(diff.slice(1).join(","))).toBe(false);
        // 左右対称の品は「向きだけ変わる」ことがない(見た目で区別できないため)
        for (const i of diff) {
          const b = puzzle.before[i]!;
          const a = puzzle.after[i];
          if (a && SYMMETRIC_KINDS.includes(b.kind)) expect(_sameItem({ ...a, flip: b.flip }, b)).toBe(false);
        }
      }
    }
  });

  it("消えた品: 選択肢のうち答えの品だけが後の棚にない", () => {
    for (const level of LEVELS) {
      for (let s = 0; s < 100; s++) {
        const { puzzle, answer, check } = generateMissing(seededRng(s), level);
        const key = (x: object) => JSON.stringify(x);
        const afterKeys = new Set(puzzle.after.map(key));
        const gone = puzzle.options.map((o, i) => (afterKeys.has(key(o)) ? -1 : i)).filter((i) => i >= 0);
        expect(gone.join(",")).toBe(answer);
        expect(gone).toHaveLength(puzzle.count);
        expect(puzzle.after).toHaveLength(puzzle.before.length - puzzle.count);
        expect(new Set(puzzle.before.map((b) => b.kind)).size).toBe(puzzle.before.length);
        expect(check!(answer)).toBe(true);
      }
    }
  });

  it("宝石の鑑定: 回転を除くと、違う宝石はひとつだけ", () => {
    for (const level of LEVELS) {
      for (let s = 0; s < 100; s++) {
        const { puzzle, answer } = generateGems(seededRng(s), level);
        const keys = puzzle.gems.map(gemKey);
        const odd = keys.map((k, i) => (keys.filter((x) => x === k).length === 1 ? i : -1)).filter((i) => i >= 0);
        expect(odd).toEqual([answer]);
        expect(puzzle.gems).toHaveLength({ 1: 9, 2: 12, 3: 16 }[level]);
        if (level === 1) expect(puzzle.gems.every((g) => g.rot === 0)).toBe(true);
      }
    }
  });

  it("破れた肖像画: 答えで正解、置き場所や向きがずれると不正解", () => {
    for (const level of LEVELS) {
      for (let s = 0; s < 100; s++) {
        const { puzzle, answer, check } = generateJigsaw(seededRng(s), level);
        expect(puzzle.pieces).toHaveLength(puzzle.cols * puzzle.rows);
        expect(check!(answer)).toBe(true);
        const parts = String(answer).split(",");
        const swapped = [parts[1], parts[0], ...parts.slice(2)].join(",");
        expect(checkJigsaw(puzzle, swapped)).toBe(false);
        // 余計に4回まわしても同じ向き
        const plus4 = parts.map((x) => { const [a, b] = x.split(".").map(Number); return `${a}.${b + 4}`; }).join(",");
        expect(checkJigsaw(puzzle, plus4)).toBe(true);
        if (level === 3) {
          const unturned = parts.map((x) => `${x.split(".")[0]}.0`).join(",");
          if (puzzle.pieces.some((p) => p.rot !== 0)) expect(checkJigsaw(puzzle, unturned)).toBe(false);
        }
      }
    }
  });

  it("4本の選び方: 毎回ちがう4本で、文章を読むものは1本まで", () => {
    for (let s = 0; s < 300; s++) {
      const r = pickRounds(seededRng(s));
      expect(new Set(r).size).toBe(4);
      expect(r.filter((g) => TEXT_MINIGAMES.includes(g)).length).toBeLessThanOrEqual(1);
      expect(EASY_START).toContain(r[0]); // 捜査1は一目で分かるもの
    }
    // 絵だけのルールでも捜査1は一目で分かるもの
    for (let s = 0; s < 100; s++) {
      const r = pickRounds(seededRng(s), ALL_MINIGAMES.filter((g) => !TEXT_MINIGAMES.includes(g)));
      expect(new Set(r).size).toBe(4);
      expect(EASY_START).toContain(r[0]);
    }
  });
});

// ---- ゲーム全体の流れ(タイマーは手動で進める) ----

/**
 * autoBrief: ミニゲームの説明(briefing)で、人間全員がすぐ「始める」を押したことにする。
 * 説明の流れそのものを調べるテストでは false にする
 */
function setup(timings?: Partial<Timings>, seed = 42, autoBrief = true) {
  const inbox = new Map<string, ServerMsg[]>();
  let now = 1_000_000;
  // 複数のタイマーを時刻順に持つ(CPUの行動もタイマーで動く)
  let timers: { at: number; fn: () => void }[] = [];
  let idSeq = 0;
  const game = new Game(
    "ABCD",
    {
      send: (id, msg) => inbox.set(id, [...(inbox.get(id) ?? []), msg]),
      now: () => now,
      setTimer: (ms, fn) => {
        const t = { at: now + ms, fn };
        timers.push(t);
        return () => {
          timers = timers.filter((x) => x !== t);
        };
      },
      rng: seededRng(seed),
      newId: () => `p${++idSeq}`,
    },
    { introMs: 1000, minigameMs: 60_000, roundResultMs: 1000, accusationMs: 30_000, wrongPenaltyMs: 5000, ...timings },
  );
  const handle = game.handle.bind(game);
  const skipBriefing = () => {
    const ph = game._debug.phase;
    if (!autoBrief || ph.kind !== "minigame" || !ph.briefing) return;
    for (const id of game._debug.humans()) handle(id, { t: "ready" });
  };
  game.handle = (id, msg) => {
    handle(id, msg);
    skipBriefing();
  };
  /** 一番早いタイマーを1つ進める */
  const advance = () => {
    timers.sort((a, b) => a.at - b.at);
    const t = timers.shift();
    if (!t) throw new Error("タイマーがありません");
    now = t.at;
    t.fn();
    skipBriefing();
  };
  const last = <T extends ServerMsg["t"]>(id: string, t: T) =>
    [...(inbox.get(id) ?? [])].reverse().find((m) => m.t === t) as Extract<ServerMsg, { t: T }> | undefined;
  const wait = (ms: number) => {
    now += ms;
  };
  return { game, advance, last, inbox, wait, timerCount: () => timers.length };
}

describe("ゲームの進行", () => {
  it("部屋主が選んだ難しさで、ラウンドごとに段階が上がる", () => {
    const { game, advance, last } = setup();
    const a = game.join("のん") as string;
    const b = game.join("友達") as string;
    game.handle(b, { t: "settings", difficulty: "hard" }); // 部屋主以外は変えられない
    expect(last(a, "room")?.difficulty ?? "normal").toBe("normal");
    game.handle(a, { t: "settings", difficulty: "easy" });
    expect(last(b, "room")?.difficulty).toBe("easy");
    game.handle(a, { t: "start" });
    advance();
    const levels: number[] = [];
    for (let round = 1; round <= 4; round++) {
      const ph = game._debug.phase;
      if (ph.kind !== "minigame") throw new Error("minigameではない");
      levels.push(ph.level);
      advance(); // 時間切れ
      advance(); // 結果 → 次へ
    }
    expect(levels).toEqual([1, 1, 1, 2]);
  });

  it("2人で部屋作成→ミニゲーム3本→告発→得点発表まで進む", () => {
    const { game, advance, last } = setup();
    const a = game.join("のん") as string;
    game.resendState(a);
    const b = game.join("友達") as string;
    game.resendState(b);
    expect(last(a, "welcome")?.roomCode).toBe("ABCD");
    expect(last(b, "room")?.players.map((p) => p.isHost)).toEqual([true, false]);

    game.handle(b, { t: "start" }); // ホスト以外は開始できない
    expect(game._debug.phase.kind).toBe("lobby");
    game.handle(a, { t: "start" });
    expect(game._debug.phase.kind).toBe("intro");
    // 犯人は送られていない
    expect(JSON.stringify(last(a, "room"))).not.toContain("culprit");

    advance(); // intro → round 1
    for (let round = 1; round <= 4; round++) {
      expect(game._debug.phase).toMatchObject({ kind: "minigame", round });
      const answer = game._debug.answer!;
      expect(last(a, "puzzle")?.round).toBe(round);
      // a は1回まちがえてから正解、b は正解
      game.handle(a, { t: "answer", round, answer: typeof answer === "number" ? (answer + 1) % 5 : "WRONG", elapsedMs: 1000 });
      // まちがえたときの罰はどのミニゲームも5秒
      expect(last(a, "answerResult")).toMatchObject({ t: "answerResult", correct: false, penaltyMs: 5000 });
      game.handle(a, { t: "answer", round, answer, elapsedMs: 2000 });
      game.handle(b, { t: "answer", round, answer, elapsedMs: 4000 });
      // 全員正解したら時間切れを待たずに結果へ
      expect(game._debug.phase.kind).toBe("roundResult");
      const res = last(b, "roundResult")!;
      expect(res.ranking[0].name).toBe("友達"); // 4秒 < 2秒+5秒
      // 解いた人は質問カードを選ぶ。1位は特徴の質問3枚、2位はアリバイの質問2枚
      // (候補が1人まで絞れたあとは、カードではなく今までどおりの手がかりになる)
      const ra = last(a, "roundResult")!;
      if (res.cards) expect(res.cards.every((c) => c.tier === "decisive")).toBe(true);
      if (ra.cards) expect(ra.cards.map((c) => c.tier)).toEqual(["witness", "witness"]);
      if (res.cards) {
        game.handle(b, { t: "askCard", round, index: 0 });
        expect(last(b, "cardAnswer")).toMatchObject({ round, clue: { kind: "decisive" } });
      } else expect(res.clue?.kind).toBe("decisive");
      if (!ra.cards) expect(ra.clue?.kind).toBe("witness");
      advance(); // a は選ばずに進む → サーバーが1枚選ぶ
      if (ra.cards) expect(last(a, "cardAnswer")).toMatchObject({ round, clue: { kind: "witness" } });
    }

    expect(game._debug.phase.kind).toBe("accusation");
    const culprit = game._debug.caseFile!.culpritId;
    const treasure = game._debug.caseFile!.treasureId;
    game.handle(a, { t: "accuse", guestId: culprit, treasureId: treasure });
    expect(game._debug.phase.kind).toBe("accusation");
    game.handle(b, { t: "accuse", guestId: (culprit + 1) % 8, treasureId: treasure });

    expect(game._debug.phase.kind).toBe("finale");
    const fin = last(a, "finale")!.result;
    expect(fin.culpritId).toBe(culprit);
    const scoreA = fin.finalScores.find((s) => s.name === "のん")!.score;
    const scoreB = fin.finalScores.find((s) => s.name === "友達")!.score;
    expect(scoreA).toBe(2 * 4 + 15); // 順位点2点×4 + 犯人10 + 盗品5
    expect(scoreB).toBe(3 * 4 + 5);

    game.handle(a, { t: "rematch" });
    expect(game._debug.phase.kind).toBe("lobby");
  });

  it("時間切れの人はうわさ話をもらい、0点になる", () => {
    const { game, advance, last } = setup();
    const a = game.join("A") as string;
    const b = game.join("B") as string;
    const c = game.join("C") as string;
    game.handle(a, { t: "start" });
    advance();
    const answer = game._debug.answer!;
    game.handle(a, { t: "answer", round: 1, answer, elapsedMs: 1000 });
    game.handle(b, { t: "answer", round: 1, answer, elapsedMs: 2000 });
    advance(); // c は時間切れ
    const rk = last(c, "roundResult")!;
    expect(rk.ranking.map((r) => r.clueKind)).toEqual(["decisive", "witness", "rumor"]);
    expect(rk.ranking[2]).toMatchObject({ solved: false, points: 0, timeMs: -1 });
  });

  it("ゲーム中は新しい人は入れないが、同じIDなら再接続できる", () => {
    const { game, last } = setup();
    const a = game.join("A") as string;
    game.join("B");
    game.handle(a, { t: "start" });
    expect(game.join("C")).toMatchObject({ error: expect.stringContaining("この部屋はもうゲームが始まっています") });
    game.leave(a);
    expect(game.join("A", a)).toBe(a);
    game.resendState(a);
    expect(last(a, "room")?.players.find((p) => p.id === a)?.connected).toBe(true);
  });

  it("全員が準備OKなら開幕と捜査結果を待たずに進む", () => {
    const { game, last } = setup({ introMs: 30_000, roundResultMs: 30_000 });
    const a = game.join("A") as string;
    const b = game.join("B") as string;
    game.handle(a, { t: "start" });
    game.handle(a, { t: "ready" });
    expect(game._debug.phase.kind).toBe("intro");
    expect(last(b, "room")?.readyIds).toEqual([a]);
    game.handle(b, { t: "ready" });
    expect(game._debug.phase).toMatchObject({ kind: "minigame", round: 1 });
    const answer = game._debug.answer!;
    game.handle(a, { t: "answer", round: 1, answer, elapsedMs: 1000 });
    game.handle(b, { t: "answer", round: 1, answer, elapsedMs: 2000 });
    expect(game._debug.phase.kind).toBe("roundResult");
    game.handle(a, { t: "ready" });
    game.handle(b, { t: "ready" });
    expect(game._debug.phase).toMatchObject({ kind: "minigame", round: 2 });
    // ミニゲーム中の準備OKは無視される
    game.handle(a, { t: "ready" });
    expect(last(a, "room")?.readyIds).toEqual([]);
  });

  it("1人モード: CPUのライバル2人と最後まで遊べる", () => {
    const { game, advance, last } = setup();
    const me = game.join("のん") as string;
    expect(game.addCpu("ミナト", 0.3)).toBeTruthy();
    expect(game.addCpu("ヴェラ", 0.9)).toBeTruthy();
    game.resendState(me);
    expect(last(me, "room")?.players.map((p) => [p.isHost, p.cpu])).toEqual([
      [true, false],
      [false, true],
      [false, true],
    ]);
    game.handle(me, { t: "start" });
    // CPUは常に準備OKなので、自分が押せば進む
    game.handle(me, { t: "ready" });
    for (let round = 1; round <= 4; round++) {
      expect(game._debug.phase).toMatchObject({ kind: "minigame", round });
      // 自分は答えず、CPUの行動と時間切れだけで進める
      while (game._debug.phase.kind === "minigame") advance();
      const res = last(me, "roundResult")!;
      expect(res.ranking).toHaveLength(3);
      const mine = res.ranking.find((r) => r.name === "のん")!;
      expect(mine).toMatchObject({ solved: false, points: 0, clueKind: "rumor" }); // 時間切れはうわさ話
      game.handle(me, { t: "ready" });
    }
    expect(game._debug.phase.kind).toBe("accusation");
    while (game._debug.accusations.size < 2) advance(); // CPUが告発する
    game.handle(me, { t: "accuse", guestId: 0, treasureId: 0 });
    expect(game._debug.phase.kind).toBe("finale");
    expect(last(me, "finale")!.result.accusations).toHaveLength(3);
  });

  it("1人モード: 自分が解いたらCPUを待たずに結果へ進み、順位はCPUの解答時間どおり", () => {
    const { game, last } = setup();
    const me = game.join("のん") as string;
    game.addCpu("ミナト", 0.3);
    game.addCpu("ヴェラ", 0.9);
    game.handle(me, { t: "start" });
    game.handle(me, { t: "ready" });
    expect(game._debug.phase).toMatchObject({ kind: "minigame", round: 1 });
    game.handle(me, { t: "answer", round: 1, answer: game._debug.answer!, elapsedMs: 1000 });
    expect(game._debug.phase.kind).toBe("roundResult");
    const res = last(me, "roundResult")!;
    expect(res.ranking[0]).toMatchObject({ name: "のん", solved: true, clueKind: "decisive" });
    // 解いたCPUの時間は早い順に並ぶ
    const times = res.ranking.filter((r) => r.solved).map((r) => r.timeMs);
    expect([...times].sort((x, y) => x - y)).toEqual(times);
  });

  it("諦める: 時間切れと同じ扱いで、全員が解くか諦めると結果へ進む", () => {
    const { game, advance, last } = setup({ minigameMs: 90_000 });
    const a = game.join("のん") as string;
    const b = game.join("友達") as string;
    game.handle(a, { t: "start" });
    advance();
    const ph0 = game._debug.phase;
    if (ph0.kind !== "minigame") throw new Error("minigameではない");
    game.handle(a, { t: "giveUp", round: 1 });
    expect(last(b, "room")?.gaveUpIds).toEqual([a]);
    // 諦めたあとの答えは受け付けない。もう1人の残り時間は縮まない
    game.handle(a, { t: "answer", round: 1, answer: game._debug.answer!, elapsedMs: 3000 });
    expect(last(a, "answerResult")).toBeUndefined();
    const ph = game._debug.phase;
    if (ph.kind !== "minigame") throw new Error("minigameではない");
    expect(ph.endsAt).toBe(ph0.endsAt);
    game.handle(b, { t: "answer", round: 1, answer: game._debug.answer!, elapsedMs: 5000 });
    expect(game._debug.phase.kind).toBe("roundResult");
    const res = last(a, "roundResult")!;
    expect(res.ranking[0]).toMatchObject({ name: "友達", solved: true, clueKind: "decisive" });
    expect(res.ranking[1]).toMatchObject({ name: "のん", solved: false, gaveUp: true, points: 0, clueKind: "rumor" });
  });

  it("1人モード: 諦めるとCPUを待たずに結果へ進む", () => {
    const { game, last } = setup();
    const me = game.join("のん") as string;
    game.addCpu("ミナト", 0.3);
    game.addCpu("ヴェラ", 0.9);
    game.handle(me, { t: "start" });
    game.handle(me, { t: "ready" });
    game.handle(me, { t: "giveUp", round: 1 });
    expect(game._debug.phase.kind).toBe("roundResult");
    expect(last(me, "roundResult")!.ranking.find((r) => r.name === "のん")).toMatchObject({ solved: false, gaveUp: true, points: 0 });
  });

  it("2人以上で最後の1人になると、残り時間が20秒に縮む", () => {
    const { game, advance, last } = setup({ minigameMs: 90_000 });
    const a = game.join("のん") as string;
    const b = game.join("友達") as string;
    game.handle(a, { t: "start" });
    advance();
    const ph0 = game._debug.phase;
    if (ph0.kind !== "minigame") throw new Error("minigameではない");
    game.handle(a, { t: "answer", round: 1, answer: game._debug.answer!, elapsedMs: 3000 });
    const ph = game._debug.phase;
    if (ph.kind !== "minigame") throw new Error("minigameではない");
    expect(ph.lastSpurt).toBe(true);
    expect(ph.endsAt).toBeLessThan(ph0.endsAt);
    expect(last(b, "room")?.phase).toMatchObject({ kind: "minigame", lastSpurt: true });
    advance(); // 20秒で時間切れ
    expect(game._debug.phase.kind).toBe("roundResult");
    expect(LAST_SPURT_MS).toBe(20_000);
  });

  it("ミニゲームの説明を読んでいる間は時間が進まず、全員が始めると同じ時刻から数え始める", () => {
    const { game, advance, last, wait } = setup({ minigameMs: 90_000 }, 42, false);
    const a = game.join("のん") as string;
    const b = game.join("友達") as string;
    game.handle(a, { t: "start" });
    game.handle(a, { t: "ready" });
    game.handle(b, { t: "ready" });
    const ph0 = game._debug.phase;
    expect(ph0).toMatchObject({ kind: "minigame", round: 1, briefing: true, endsAt: 0 });
    // 説明中は答えも諦めも受け付けない
    game.handle(a, { t: "answer", round: 1, answer: game._debug.answer!, elapsedMs: 1000 });
    game.handle(a, { t: "giveUp", round: 1 });
    expect(last(a, "answerResult")).toBeUndefined();
    expect(last(a, "room")?.gaveUpIds).toEqual([]);
    // 1人が読み終えても、もう1人を待つ(どれだけ読んでいても時間は減らない)
    wait(60_000);
    game.handle(a, { t: "ready" });
    expect(game._debug.phase).toMatchObject({ briefing: true });
    expect(last(b, "room")?.readyIds).toEqual([a]);
    wait(30_000);
    game.handle(b, { t: "ready" });
    const ph = game._debug.phase;
    if (ph.kind !== "minigame") throw new Error("minigameではない");
    expect(ph.briefing).toBeUndefined();
    // 3・2・1 のあとに問題が開き、そこから90秒
    const now = last(a, "room")!.serverTime;
    expect(ph.startsAt).toBe(now + COUNTDOWN_MS);
    expect(ph.endsAt).toBe(now + COUNTDOWN_MS + 90_000);
    expect(last(b, "room")?.phase).toMatchObject({ startsAt: ph.startsAt, endsAt: ph.endsAt });
    advance(); // 時間切れ
    expect(game._debug.phase.kind).toBe("roundResult");
  });

  it("2人以上で読み終えない人がいても、説明は2分で打ち切って始まる", () => {
    const { game, advance } = setup({}, 42, false);
    const a = game.join("のん") as string;
    game.join("友達");
    game.handle(a, { t: "start" });
    advance(); // 開幕も打ち切りあり
    expect(game._debug.phase).toMatchObject({ kind: "minigame", briefing: true });
    game.handle(a, { t: "ready" });
    advance();
    expect(game._debug.phase).toMatchObject({ kind: "minigame", round: 1 });
    expect((game._debug.phase as { briefing?: boolean }).briefing).toBeUndefined();
    expect(BRIEFING_MAX_MS).toBe(120_000);
  });

  it("1人モード: 開幕とミニゲームの説明は時間制限なし。CPUは始まってから解き始める", () => {
    const { game, advance, timerCount, last } = setup({}, 42, false);
    const me = game.join("のん") as string;
    game.addCpu("ミナト", 0.3);
    game.addCpu("ヴェラ", 0.9);
    game.handle(me, { t: "start" });
    expect(game._debug.phase).toMatchObject({ kind: "intro", endsAt: 0 });
    expect(timerCount()).toBe(0);
    game.handle(me, { t: "ready" });
    expect(game._debug.phase).toMatchObject({ kind: "minigame", briefing: true });
    expect(timerCount()).toBe(0); // 読んでいる間は何も進まない
    game.handle(me, { t: "ready" });
    const ph = game._debug.phase;
    if (ph.kind !== "minigame") throw new Error("minigameではない");
    while (game._debug.phase.kind === "minigame") advance();
    // CPUの時間は 3・2・1 のあとから数えた値
    const res = last(me, "roundResult")!;
    for (const r of res.ranking.filter((x) => x.solved)) expect(r.timeMs).toBeLessThan(60_000);
  });

  it("1人モード: 遊び中に遊び方を開いている間は時間もCPUも止まる", () => {
    const { game, advance, wait, timerCount } = setup({ minigameMs: 90_000 });
    const me = game.join("のん") as string;
    game.addCpu("ヴェラ", 0.9);
    game.handle(me, { t: "start" });
    game.handle(me, { t: "ready" });
    const ph0 = game._debug.phase;
    if (ph0.kind !== "minigame") throw new Error("minigameではない");
    wait(10_000);
    game.handle(me, { t: "pause", on: true });
    expect(game._debug.phase).toMatchObject({ pausedLeft: ph0.endsAt - (ph0.startsAt! - COUNTDOWN_MS) - 10_000 });
    expect(timerCount()).toBe(0);
    wait(600_000); // 10分止めていても
    game.handle(me, { t: "pause", on: false });
    const ph1 = game._debug.phase;
    if (ph1.kind !== "minigame") throw new Error("minigameではない");
    expect(ph1.pausedLeft).toBeUndefined();
    expect(ph1.endsAt).toBe(ph0.endsAt + 600_000);
    expect(ph1.startsAt).toBe(ph0.startsAt! + 600_000);
    expect(timerCount()).toBeGreaterThan(0);
    while (game._debug.phase.kind === "minigame") advance();
    expect(game._debug.phase.kind).toBe("roundResult");
  });

  it("1人モード: 3・2・1 の間は一時停止できない", () => {
    const { game } = setup({ minigameMs: 90_000 });
    const me = game.join("のん") as string;
    game.addCpu("ヴェラ", 0.9);
    game.handle(me, { t: "start" });
    game.handle(me, { t: "ready" });
    const ph0 = game._debug.phase;
    game.handle(me, { t: "pause", on: true });
    expect(game._debug.phase).toEqual(ph0);
  });

  it("2人以上のときは一時停止できない", () => {
    const { game } = setup({ minigameMs: 90_000 });
    const a = game.join("のん") as string;
    game.join("友達");
    game.handle(a, { t: "start" });
    game.handle(a, { t: "ready" });
    game._debug.humans().forEach((id) => game.handle(id, { t: "ready" }));
    const ph0 = game._debug.phase;
    game.handle(a, { t: "pause", on: true });
    expect(game._debug.phase).toEqual(ph0);
  });

  it("練習の事件は、時間切れでもうわさ話(嘘のある手がかり)にならない", () => {
    const { game, advance, last } = setup();
    game.setRules({ tutorial: true, pictureOnly: true });
    const a = game.join("のん") as string;
    game.addCpu("ミナト", 0.25);
    game.handle(a, { t: "start" });
    game.handle(a, { t: "ready" }); // 1人モードの開幕は時間制限なし
    for (let r = 1; r <= 4; r++) {
      while (game._debug.phase.kind === "minigame") advance(); // 人間は解かない(時間切れ)
      expect(last(a, "roundResult")?.ranking.find((x) => x.playerId === a)?.clueKind).not.toBe("rumor");
      while (game._debug.phase.kind === "roundResult") advance();
    }
  });

  it("5人目は入れない", () => {
    const { game } = setup();
    for (let i = 0; i < 4; i++) expect(typeof game.join(`P${i}`)).toBe("string");
    expect(game.join("P5")).toHaveProperty("error");
  });
});

describe("早期告発", () => {
  it("捜査結果の画面で告発すると最後まで固定され、当たれば上乗せ点が付く", () => {
    const { game, advance, last } = setup();
    const a = game.join("のん") as string;
    const b = game.join("友達") as string;
    game.handle(a, { t: "start" });
    advance(); // intro → round 1
    advance(); // 時間切れ → 結果1
    expect(game._debug.phase.kind).toBe("roundResult");
    const c = game._debug.caseFile!;
    game.handle(a, { t: "accuse", guestId: c.culpritId, treasureId: c.treasureId });
    // 誰を告発したかは送らない。早期告発したことだけ
    const room = last(b, "room")!;
    expect(room.earlyAccused).toEqual([{ playerId: a, round: 1 }]);
    expect(JSON.stringify(room)).not.toContain(`"guestId"`);
    // 2回目は受け付けない
    game.handle(a, { t: "accuse", guestId: (c.culpritId + 1) % 8, treasureId: c.treasureId });
    for (let i = 0; i < 7; i++) advance(); // 残り3ラウンドと最後の結果
    expect(game._debug.phase.kind).toBe("accusation");
    // 告発の時間に送っても変わらない
    game.handle(a, { t: "accuse", guestId: (c.culpritId + 1) % 8, treasureId: c.treasureId });
    game.handle(b, { t: "accuse", guestId: c.culpritId, treasureId: c.treasureId });
    const f = last(a, "finale")!.result;
    const fa = f.accusations.find((x) => x.playerId === a)!;
    const fb = f.accusations.find((x) => x.playerId === b)!;
    expect(fa).toMatchObject({ guestId: c.culpritId, early: 1, bonus: 9, points: 24 });
    expect(fb.points).toBe(15);
    expect(f.highlights?.map((h) => h.title)).toContain("早期告発の名探偵");
  });
});

describe("質問カードの進行", () => {
  it("カードは1回だけ選べ、答えは本人の手帳に入る。CPUはその場で選ぶ", () => {
    const { game, advance, last, inbox } = setup({ roundResultMs: 30_000 });
    const a = game.join("のん") as string;
    const cpu = game.addCpu("ミナト", 1)!;
    game.handle(a, { t: "start" });
    game.handle(a, { t: "ready" }); // 1人モードの開幕は時間制限なし
    game.handle(a, { t: "answer", round: 1, answer: game._debug.answer!, elapsedMs: 1 });
    // CPU は早送りで2位以下
    const res = last(a, "roundResult")!;
    expect(res.ranking[0].playerId).toBe(a);
    expect(res.cards).toHaveLength(3);
    expect(res.clue).toBeUndefined();
    expect(JSON.stringify(res.cards)).not.toMatch(/はい|いいえ/); // 答えは選ぶまで送らない
    game.handle(a, { t: "askCard", round: 1, index: 1 });
    const ans = last(a, "cardAnswer")!;
    expect(ans.clue.text).toContain(res.cards![1].text);
    const count = (inbox.get(a) ?? []).filter((m) => m.t === "cardAnswer").length;
    game.handle(a, { t: "askCard", round: 1, index: 0 }); // 2回目は無視
    expect((inbox.get(a) ?? []).filter((m) => m.t === "cardAnswer").length).toBe(count);
    expect(game._debug.clues(a).some((c) => c.text === ans.clue.text)).toBe(true);
    expect(game._debug.clues(cpu).filter((c) => c.round === 1 && (c.kind === "witness" || c.kind === "decisive"))).toHaveLength(1);
  });
});

describe("質問カードと入り直し", () => {
  it("結果の画面で入り直すと、選んでいないカードが届いて選べる。選んだあとなら答えが届く", () => {
    const { game, advance, last, inbox } = setup({ roundResultMs: 30_000 });
    const a = game.join("A") as string;
    const b = game.join("B") as string;
    game.handle(a, { t: "start" });
    advance();
    const answer = game._debug.answer!;
    game.handle(a, { t: "answer", round: 1, answer, elapsedMs: 1000 });
    game.handle(b, { t: "answer", round: 1, answer, elapsedMs: 2000 });
    const cards = last(a, "roundResult")!.cards!;
    game.handle(b, { t: "askCard", round: 1, index: 0 });
    const bAnswer = last(b, "cardAnswer")!.clue;
    game.leave(a);
    game.leave(b);
    inbox.clear();
    expect(game.join("A", a)).toBe(a);
    game.resendState(a);
    expect(last(a, "roundResult")?.cards).toEqual(cards);
    game.handle(a, { t: "askCard", round: 1, index: 2 });
    expect(last(a, "cardAnswer")?.clue.text).toContain(cards[2].text);
    expect(game.join("B", b)).toBe(b);
    game.resendState(b);
    expect(last(b, "roundResult")?.cards).toBeTruthy();
    expect(last(b, "cardAnswer")?.clue).toEqual(bAnswer);
  });
});

describe("ミニゲームに出る招待客と現場の手がかり", () => {
  it("防犯カメラ: 怪盗は映らず、手がかりの人は映像に映っている", () => {
    for (let s = 0; s < 100; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      const gen = generateCamera(rng, c.guests, ((s % 3) + 1) as 1 | 2 | 3, c.culpritId);
      expect(gen.puzzle.scene.some((r) => r.guestId === c.culpritId)).toBe(false);
      expect(gen.scene).toBeTruthy();
      expect(gen.puzzle.scene.some((r) => r.guestId === gen.scene!.guestId)).toBe(true);
      expect(gen.scene!.text).toContain(c.guests[gen.scene!.guestId].name);
    }
  });

  it("指紋照合: 候補には別々の招待客の名前が付き、正解の指紋の持ち主は怪盗ではない", () => {
    for (let s = 0; s < 100; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      const gen = generateFingerprint(rng, ((s % 3) + 1) as 1 | 2 | 3, c.guests, c.culpritId);
      const owners = gen.puzzle.owners!;
      expect(owners).toHaveLength(gen.puzzle.candidates.length);
      expect(new Set(owners).size).toBe(owners.length);
      expect(owners[Number(gen.answer)]).toBe(gen.scene!.guestId);
      expect(gen.scene!.guestId).not.toBe(c.culpritId);
    }
    // 練習(怪盗なし)では名前も手がかりも付かない
    const prac = generateFingerprint(seededRng(1), 2);
    expect(prac.puzzle.owners).toBeUndefined();
    expect(prac.scene).toBeUndefined();
  });

  it("足跡をたどれ: 行き着いた部屋にいた人は怪盗ではない", () => {
    for (let s = 0; s < 100; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      const gen = generateFootprints(rng, ((s % 3) + 1) as 1 | 2 | 3, c.guests, c.culpritId);
      expect(gen.scene!.guestId).not.toBe(c.culpritId);
      expect(gen.scene!.text).toContain(gen.puzzle.rooms[Number(gen.answer)]);
    }
  });

  it("解いた人だけが現場の手がかりをもらい、質問は全員に見えるが答えは見えない", () => {
    const { game, advance, last } = setup({ roundResultMs: 30_000 });
    const a = game.join("A") as string;
    const b = game.join("B") as string;
    const c = game.join("C") as string;
    game.handle(a, { t: "start" });
    game._debug.rounds[0] = "camera";
    advance();
    expect(game._debug.phase).toMatchObject({ kind: "minigame", game: "camera" });
    const answer = game._debug.answer!;
    game.handle(a, { t: "answer", round: 1, answer, elapsedMs: 1000 });
    game.handle(b, { t: "answer", round: 1, answer, elapsedMs: 2000 });
    advance(); // c は時間切れ
    const culprit = game._debug.caseFile!.culpritId;
    const ra = last(a, "roundResult")!;
    expect(ra.scene).toMatchObject({ kind: "scene", round: 1 });
    expect(ra.scene!.clears).not.toContain(culprit);
    expect(last(b, "roundResult")!.scene).toEqual(ra.scene);
    expect(last(c, "roundResult")!.scene).toBeUndefined();
    expect(game._debug.clues(c).some((x) => x.kind === "scene")).toBe(false);
    // 現場の手がかりで消えた人について聞くカードは出ない
    const cleared = game._debug.caseFile!.guests[ra.scene!.clears![0]].name;
    expect(last(b, "roundResult")!.cards!.some((x) => x.text.includes(cleared))).toBe(false);
    // 質問は全員の画面に出る。答え(はい・いいえ)は出ない
    game.handle(a, { t: "askCard", round: 1, index: 0 });
    const ph = last(c, "room")!.phase;
    if (ph.kind !== "roundResult") throw new Error("結果ではない");
    expect(ph.asked).toEqual([{ playerId: a, text: ra.cards![0].text }]);
    expect(JSON.stringify(ph)).not.toMatch(/はい|いいえ|はっきり/);
  });

  it("1人モード: CPUの質問は結果の画面が出たときから見えている", () => {
    const { game, advance, last } = setup({ roundResultMs: 30_000 });
    const me = game.join("のん") as string;
    game.addCpu("ミナト", 1);
    game.addCpu("ハリス", 1);
    game.handle(me, { t: "start" });
    game.handle(me, { t: "ready" }); // 1人モードの開幕は時間制限なし
    while (game._debug.phase.kind === "minigame") advance(); // 人間は時間切れ、CPUが解く
    const ph = last(me, "room")!.phase;
    if (ph.kind !== "roundResult") throw new Error("結果ではない");
    const solvedCpus = last(me, "roundResult")!.ranking.filter((r) => r.solved && r.playerId !== me);
    expect(ph.asked?.length ?? 0).toBeLessThanOrEqual(solvedCpus.length);
    for (const q of ph.asked ?? []) expect(solvedCpus.some((r) => r.playerId === q.playerId)).toBe(true);
  });
});

describe("次の捜査を選ぶ", () => {
  it("点数がいちばん低い人が2つから選ぶと、次の捜査がそれになる。ほかの人は選べない", () => {
    const { game, advance, last } = setup({ roundResultMs: 30_000 });
    const a = game.join("A") as string;
    const b = game.join("B") as string;
    game.handle(a, { t: "start" });
    advance();
    game.handle(a, { t: "answer", round: 1, answer: game._debug.answer!, elapsedMs: 1000 });
    advance(); // b は時間切れ → b が最下位
    const ph = game._debug.phase;
    if (ph.kind !== "roundResult" || !ph.nextPick) throw new Error("選ぶ画面になっていない");
    expect(ph.nextPick.chooserId).toBe(b);
    expect(ph.nextPick.options).toHaveLength(2);
    expect(ph.nextPick.options[0]).toBe(game._debug.rounds[1]);
    expect(game._debug.rounds).not.toContain(ph.nextPick.options[1]);
    const alt = ph.nextPick.options[1];
    game.handle(a, { t: "pickNext", round: 1, game: alt }); // a は選べない
    expect(last(b, "room")?.phase).not.toMatchObject({ nextPick: { chosen: alt } });
    game.handle(b, { t: "pickNext", round: 1, game: "safe" === alt ? "cipher" : "safe" }); // 選択肢にないもの
    game.handle(b, { t: "pickNext", round: 1, game: alt });
    expect(last(a, "room")?.phase).toMatchObject({ kind: "roundResult", nextPick: { chosen: alt } });
    game.handle(a, { t: "ready" });
    game.handle(b, { t: "ready" });
    expect(game._debug.phase).toMatchObject({ kind: "minigame", round: 2, game: alt });
  });

  it("選ばなければ予定どおり。文章を読むミニゲームは1試合1本まで。最後の捜査のあとは選ばない", () => {
    for (let seed = 0; seed < 30; seed++) {
      const { game, advance } = setup({}, seed);
      const a = game.join("A") as string;
      game.join("B");
      game.handle(a, { t: "start" });
      advance();
      for (let round = 1; round <= 4; round++) {
        while (game._debug.phase.kind === "minigame") advance();
        const ph = game._debug.phase;
        if (ph.kind !== "roundResult") throw new Error("結果ではない");
        if (round === 4) expect(ph.nextPick).toBeUndefined();
        else {
          expect(ph.nextPick).toBeTruthy();
          // 選択肢のどちらを選んでも、文章を読むものは1本まで
          for (const g of ph.nextPick!.options) {
            const rounds = [...game._debug.rounds];
            rounds[round] = g;
            expect(rounds.filter((x) => TEXT_MINIGAMES.includes(x)).length).toBeLessThanOrEqual(1);
          }
          const planned = game._debug.rounds[round];
          advance();
          expect(game._debug.phase).toMatchObject({ kind: "minigame", game: planned });
          continue;
        }
        advance();
      }
    }
  });

  it("1人モードでCPUが最下位なら、CPUがその場で選ぶ", () => {
    const { game, advance } = setup({ roundResultMs: 30_000 });
    const a = game.join("のん") as string;
    game.addCpu("ミナト", 0);
    game.handle(a, { t: "start" });
    game.handle(a, { t: "ready" }); // 1人モードの開幕は時間制限なし
    game.handle(a, { t: "answer", round: 1, answer: game._debug.answer!, elapsedMs: 1 });
    while (game._debug.phase.kind === "minigame") advance();
    const ph = game._debug.phase;
    if (ph.kind !== "roundResult" || !ph.nextPick) throw new Error("選ぶ画面になっていない");
    if (ph.nextPick.chooserId !== a) expect(ph.nextPick.chosen).toBeTruthy();
  });
});

describe("メモ(情報交換)", () => {
  it("捜査結果の画面で1ラウンド1回だけ、相手の手帳にメモが届く", () => {
    const { game, advance, last } = setup();
    const a = game.join("のん") as string;
    const b = game.join("友達") as string;
    game.handle(a, { t: "start" });
    advance();
    game.handle(a, { t: "tip", to: b, guestId: 3 }); // 捜査中は渡せない
    expect(last(b, "clues")?.clues.some((c) => c.kind === "tip") ?? false).toBe(false);
    advance(); // 結果1
    game.handle(a, { t: "tip", to: b, guestId: 3 });
    game.handle(a, { t: "tip", to: b, guestId: 4 }); // 2回目は無視
    game.handle(a, { t: "tip", to: a, guestId: 5 }); // 自分には渡せない
    const tips = last(b, "clues")!.clues.filter((c) => c.kind === "tip");
    expect(tips).toHaveLength(1);
    expect(tips[0]).toMatchObject({ clears: [3], round: 1 });
    expect(tips[0].text).toContain("のんからのメモ");
    expect(last(a, "tipSent")).toEqual({ t: "tipSent", round: 1 });
  });
});

describe("内通者モード", () => {
  it("3人以上なら1人だけに役目と答えが届き、外れた探偵の数だけ得点、当てた探偵にも得点", () => {
    const { game, advance, last } = setup();
    const ids = ["A", "B", "C"].map((n) => game.join(n) as string);
    game.handle(ids[0], { t: "settings", insider: true });
    expect(last(ids[1], "room")?.insiderMode).toBe(true);
    game.handle(ids[0], { t: "start" });
    const roles = ids.map((id) => last(id, "role"));
    expect(roles.filter(Boolean)).toHaveLength(1);
    const insider = ids[roles.findIndex(Boolean)];
    const dets = ids.filter((x) => x !== insider);
    const c = game._debug.caseFile!;
    expect(roles.find(Boolean)).toMatchObject({ culpritId: c.culpritId, treasureId: c.treasureId });
    // 部屋の情報には答えも内通者も入らない
    expect(JSON.stringify(last(dets[0], "room"))).not.toMatch(/insiderId|culprit/);
    advance();
    for (let i = 0; i < 8; i++) advance();
    expect(game._debug.phase.kind).toBe("accusation");
    // 1人目は怪盗を当てて内通者も当てる、2人目は外す
    game.handle(dets[0], { t: "accuse", guestId: c.culpritId, treasureId: c.treasureId, insiderVote: insider });
    game.handle(dets[1], { t: "accuse", guestId: (c.culpritId + 1) % 8, treasureId: c.treasureId, insiderVote: dets[0] });
    const f = last(insider, "finale")!.result;
    expect(f.insider).toMatchObject({ playerId: insider, points: 4 });
    expect(f.insider!.votes.find((v) => v.playerId === dets[0])?.correct).toBe(true);
    expect(f.accusations.map((a) => a.playerId)).not.toContain(insider);
    expect(f.accusations.find((a) => a.playerId === dets[0])?.points).toBe(18);
  });

  it("2人では内通者は選ばれない", () => {
    const { game, last } = setup();
    const a = game.join("A") as string;
    const b = game.join("B") as string;
    game.handle(a, { t: "settings", insider: true });
    game.handle(a, { t: "start" });
    expect(last(a, "role")).toBeUndefined();
    expect(last(b, "role")).toBeUndefined();
  });
});

describe("途中で抜けた人の復帰", () => {
  it("ゲーム中でも、抜けた人と同じ名前なら同じ席に戻れる", () => {
    const { game, advance } = setup();
    const a = game.join("のん") as string;
    const b = game.join("友達") as string;
    game.handle(a, { t: "start" });
    advance();
    game.leave(b);
    expect(game.join("知らない人")).toMatchObject({ error: expect.any(String) });
    expect(game.join("友達")).toBe(b);
    expect(game.join("友達")).toMatchObject({ error: expect.any(String) }); // つながっている人の席は取れない
  });
});

describe("探偵の顔", () => {
  it("選んだ顔が部屋の情報に載り、選ばない人とCPUには空いている顔が割り当てられる", () => {
    const { game, last } = setup();
    const a = game.join("のん", undefined, 3) as string;
    const b = game.join("友達") as string;
    game.addCpu("CPU探偵", 0.5);
    game.resendState(a);
    const ps = last(a, "room")!.players;
    expect(ps.find((p) => p.id === a)?.avatar).toBe(3);
    const faces = ps.map((p) => p.avatar);
    expect(new Set(faces).size).toBe(3);
    for (const f of faces) expect(f).toBeGreaterThanOrEqual(0), expect(f).toBeLessThan(8);
    expect(ps.find((p) => p.id === b)?.avatar).not.toBe(3);
  });

  it("おかしな値の顔は受け付けず、再接続で選び直せる", () => {
    const { game, last } = setup();
    const a = game.join("のん", undefined, 99) as string;
    game.resendState(a);
    const f = last(a, "room")!.players[0].avatar;
    expect(f).toBeGreaterThanOrEqual(0);
    expect(f).toBeLessThan(8);
    game.join("のん", a, 5);
    game.resendState(a);
    expect(last(a, "room")!.players[0].avatar).toBe(5);
  });
});

describe("事件ファイルの特別ルール", () => {
  it("変装: 怪盗は捜査ごとに必ず仮面を変え、仮面の手がかりはその時の色で怪盗を消さない", () => {
    for (let s = 0; s < 100; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      startMaskHistory(c);
      const k = newKnowledge();
      for (let round = 1; round <= 4; round++) {
        if (round > 1) changeMasks(rng, c);
        const culprit = c.guests[c.culpritId];
        expect(culprit.maskHistory).toHaveLength(round);
        if (round > 1) expect(culprit.maskHistory![round - 1]).not.toBe(culprit.maskHistory![round - 2]);
        const clue = makeClue(rng, c, k, "decisive", round, { disguise: true });
        expect(clue.clears ?? []).not.toContain(c.culpritId);
        const m = clue.text.match(/捜査(\d)のとき、怪盗の仮面は(.)ではなかった/);
        if (m) {
          expect(Number(m[1])).toBe(round);
          const color = Object.entries(MASK_LABEL).find(([, v]) => v === m[2])![0];
          expect(clue.clears).toEqual(c.guests.filter((g) => g.mask === color).map((g) => g.id));
        }
      }
    }
  });

  it("絵だけの事件では文章のミニゲームが出ず、制限時間も事件どおりになる", () => {
    for (let i = 0; i < 20; i++) {
      const { game } = setup();
      const a = game.join("のん") as string;
      game.setRules({ pictureOnly: true, minigameMs: 60_000 });
      game.handle(a, { t: "start" });
      const rounds = game._debug.rounds;
      expect(rounds).toHaveLength(4);
      for (const r of rounds) expect(TEXT_MINIGAMES).not.toContain(r);
      game.handle(a, { t: "ready" }); // 1人モードの開幕は時間制限なし
      const ph = game._debug.phase;
      if (ph.kind !== "minigame") throw new Error("minigameではない");
      expect(ph.endsAt).toBe(1_000_000 + COUNTDOWN_MS + 60_000); // 説明を読み終えて 3・2・1 の後、60秒
    }
  });
});

describe("影絵合わせ・香水の調合", () => {
  it("影絵合わせ: 正解の組み合わせだけが通り、問題に品の番号は入らない", () => {
    for (let s = 0; s < 60; s++) {
      for (const level of [1, 2, 3] as const) {
        const g = generateShadow(seededRng(s), level);
        expect(g.puzzle.shadows).toHaveLength(g.puzzle.count);
        expect(new Set(g.puzzle.options).size).toBe(g.puzzle.options.length);
        expect(g.check!(g.answer)).toBe(true);
        expect(g.check!(String(g.answer).split(",").reverse().join(","))).toBe(true);
        const wrong = g.puzzle.options.map((_, i) => i).filter((i) => !String(g.answer).split(",").map(Number).includes(i)).slice(0, g.puzzle.count).join(",");
        expect(g.check!(wrong)).toBe(false);
        for (const sh of g.puzzle.shadows) expect(sh).not.toHaveProperty("item");
      }
    }
  });

  it("香水の調合: 見本と同じ色になれば正解(割合が同じ・丸めて同じ色になる別の割合も)", () => {
    // 3,3,4 と 2,2,3 は同じ色になる
    const bases = ["#d6304a", "#e8c230", "#f08a3c"];
    expect(mixPerfume(bases, [3, 3, 4])).toBe(mixPerfume(bases, [2, 2, 3]));
  });

  it("香水の調合: 割合が同じなら正解、ちがう色なら不正解", () => {
    for (let s = 0; s < 100; s++) {
      for (const level of [1, 2, 3] as const) {
        const g = generatePerfume(seededRng(s), level);
        const d = String(g.answer).split(",").map(Number);
        expect(mixPerfume(g.puzzle.bases, d)).toBe(g.puzzle.target);
        expect(g.check!(g.answer)).toBe(true);
        if (d.every((x) => x * 2 <= g.puzzle.maxDrops)) expect(g.check!(d.map((x) => x * 2).join(","))).toBe(true);
        const other = d.map((x, i) => (i === 0 ? (x % g.puzzle.maxDrops) + 1 : x));
        if (mixPerfume(g.puzzle.bases, other) !== g.puzzle.target) expect(g.check!(other.join(","))).toBe(false);
        expect(perfumeRatioKey(d.map((x) => x * 2))).toBe(perfumeRatioKey(d));
        expect(g.check!(d.map(() => 0).join(","))).toBe(false);
      }
    }
  });
});
