import { describe, expect, it } from "vitest";
import { checkAnswer } from "../src/game/minigames";
import { COIN_VALUES, flipCells, generateCoins, generateDance, generateSeal, ringMakesSeal, rotateCells, sealKey } from "../src/game/minigames5";
import { seededRng } from "../src/game/rng";

describe("封蝋の印章", () => {
  it("回す・反転するの基本", () => {
    const c = [1, 1, 0, 0, 1, 0, 0, 0, 0];
    let x = c;
    for (let k = 0; k < 4; k++) x = rotateCells(x, 3);
    expect(x).toEqual(c);
    expect(flipCells(flipCells(c, 3), 3)).toEqual(c);
    expect(sealKey(rotateCells(c, 3), 3)).toBe(sealKey(c, 3));
  });

  it("封蝋を押せる指輪はちょうど1つで、それが正解。封蝋と同じ向きの罠の指輪も入る", () => {
    for (let s = 0; s < 80; s++) {
      for (const level of [1, 2, 3] as const) {
        const g = generateSeal(seededRng(s), level);
        const { size: n, seal, rings } = g.puzzle;
        expect(rings).toHaveLength({ 1: 3, 2: 4, 3: 5 }[level]);
        const ok = rings.map((r, i) => (ringMakesSeal(r.cells, seal.cells, n) ? i : -1)).filter((i) => i >= 0);
        expect(ok).toEqual([g.answer]);
        expect(checkAnswer(g.answer, g.answer)).toBe(true);
        expect(checkAnswer(g.answer, (Number(g.answer) + 1) % rings.length)).toBe(false);
        // 封蝋をそのまま(反転せずに)彫った指輪が、罠として必ずある
        expect(rings.some((r) => sealKey(r.cells, n) === sealKey(seal.cells, n))).toBe(true);
        // 指輪どうしは、回しても同じ形にならない
        expect(new Set(rings.map((r) => sealKey(r.cells, n))).size).toBe(rings.length);
        if (level === 1) expect(seal.tilt).toBe(0);
      }
    }
  });
});

describe("ダンスの足取り", () => {
  it("光った順(★3は逆の順)だけが正解で、同じタイルは続かない", () => {
    for (let s = 0; s < 60; s++) {
      for (const level of [1, 2, 3] as const) {
        const g = generateDance(seededRng(s), level);
        const { steps, reverse, size } = g.puzzle;
        expect(reverse).toBe(level === 3);
        for (let i = 1; i < steps.length; i++) expect(steps[i]).not.toBe(steps[i - 1]);
        for (const t of steps) expect(t).toBeLessThan(size * size);
        const right = (reverse ? [...steps].reverse() : steps).join("-");
        expect(checkAnswer(g.answer, right)).toBe(true);
        if (reverse) expect(checkAnswer(g.answer, steps.join("-"))).toBe(steps.join("-") === right);
        expect(checkAnswer(g.answer, right.split("-").slice(1).join("-"))).toBe(false);
      }
    }
  });
});

describe("金貨の勘定", () => {
  it("偽金貨を除いた合計が正解。偽金貨は★3だけ、硬貨は重ならない", () => {
    for (let s = 0; s < 60; s++) {
      for (const level of [1, 2, 3] as const) {
        const g = generateCoins(seededRng(s), level);
        const { coins, values } = g.puzzle;
        expect(values).toEqual(COIN_VALUES);
        const sum = coins.filter((c) => !c.fake).reduce((a, c) => a + values[c.type], 0);
        expect(g.answer).toBe(sum);
        expect(checkAnswer(g.answer, String(sum))).toBe(true);
        expect(checkAnswer(g.answer, sum + 1)).toBe(false);
        expect(coins.some((c) => c.fake)).toBe(level === 3);
        for (let i = 0; i < coins.length; i++)
          for (let j = i + 1; j < coins.length; j++) {
            const dx = (coins[i].x - coins[j].x) * 640;
            const dy = (coins[i].y - coins[j].y) * 270;
            expect(Math.hypot(dx, dy)).toBeGreaterThan(60);
          }
      }
    }
  });
});
