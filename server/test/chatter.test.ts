import { describe, expect, it } from "vitest";
import { generateCase } from "../src/game/case";
import { roundLine } from "../src/game/chatter";
import { seededRng } from "../src/game/rng";

describe("CPUのつぶやき", () => {
  it("候補が2人以下になったら名前を出さない(答えを漏らさない)", () => {
    for (let s = 0; s < 200; s++) {
      const rng = seededRng(s);
      const c = generateCase(rng);
      const remaining = c.guests.slice(0, 1 + (s % 2));
      const line = roundLine(rng, "decisive", remaining);
      for (const g of c.guests) expect(line).not.toContain(g.name);
    }
  });
});
