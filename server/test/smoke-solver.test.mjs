import { expect, it } from "vitest";
import { MINIGAME_LABEL } from "../../shared/src/protocol";
import { solve } from "../scripts/smoke-solver.mjs";
import { generateCase } from "../src/game/case";
import { ALL_MINIGAMES } from "../src/game/game";
import { checkAnswer, generatePuzzle } from "../src/game/minigames";
import { seededRng } from "../src/game/rng";

it("本編の抽選対象が練習の種目と重複なく一致する", () => {
  expect([...ALL_MINIGAMES].sort()).toEqual(Object.keys(MINIGAME_LABEL).sort());
});

// 実際の通信では4種目だけが選ばれるため、ここでは抽選せず全種目を検証する。
for (const level of [1, 2, 3]) {
  it.each(ALL_MINIGAMES)(`通信テストの自動解答 ★${level} %s`, (kind) => {
    const rng = seededRng(level);
    const { guests } = generateCase(rng);
    const gen = generatePuzzle(kind, rng, guests, level);
    expect(gen.puzzle.kind).toBe(kind);
    const history = [];
    // 最も試行回数が多い席次表でも6人の並べ方は720通り。
    for (let tried = 0; tried < 720; tried++) {
      const answer = solve(gen.puzzle, tried, history);
      if (gen.check ? gen.check(answer) : checkAnswer(gen.answer, answer)) return;
      if (gen.feedback) history.push({ guess: String(answer).split("-").map(Number), ...gen.feedback(answer) });
    }
    throw new Error("720回以内に正解できませんでした");
  });
}
