// Spec for src/points.ts. Your job: make these pass, one group at a time.
//
// Han and fu give the BASE POINTS of a hand, and everybody pays a multiple of those.
//
//   basePoints(han: number, fu: number, yakuman: boolean = false): number
//
//     Up to 4 han:   fu × 2^(han + 2), but never more than 2000
//     5 han          2000    mangan
//     6, 7           3000    haneman
//     8, 9, 10       4000    baiman
//     11, 12         6000    sanbaiman
//     13 or more     8000    a normal hand can't go higher than one yakuman
//
//     If `yakuman` is true, the han come from real yakuman, and every 13 han are worth
//     8000. So a double yakuman (26) is 16000. If the rules make a yakuman worth less
//     than 13 han, it's paid like a normal hand.
//
// What people pay is rounded up to the next 100, separately for each player:
//
//   ronPoints(base: number, dealer: boolean): number
//     What the player who dealt in pays: 4 × base, or 6 × base if the winner is the dealer.
//
//   tsumoPoints(base: number, dealer: boolean): { dealer: number; others: number }
//     What the dealer pays, and what each of the other players pays.
//     If you're not the dealer: the dealer pays 2 × base, the others 1 × base each.
//     If you are: the others pay 2 × base each, and `dealer` is 0.
//
// Then put everything together:
//
//   Reading (in src/yaku.ts) gets a third field, yakuman: boolean. It's true if the yaku
//   in the reading are yakuman. winReadings has to fill it in.
//
//   type Score = { reading: Reading; han: number; fu: number; base: number }
//
//   bestScore(win: Win, rules: YakuRules = STANDARD_RULES): Score | null
//     The reading that is worth the most base points. If no reading has a yaku, the hand
//     can't win, and the answer is null.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { basePoints, bestScore, ronPoints, tsumoPoints } from "./points.js";
import { STANDARD_RULES, type YakuRules } from "./rules.js";
import type { Tile } from "./tiles.js";
import { winReadings, type Win } from "./yaku.js";

const pon = (tile: Tile): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from: 1 });

// The last tile written is the winning tile. You are North, in the South round.
function makeWin(how: "ron" | "tsumo", handText: string, ...melds: Meld[]): Win {
  const hand = parseHand(handText);
  return { hand, melds, seatWind: "N", roundWind: "S", winningTile: hand.at(-1)!, tsumo: how === "tsumo" };
}

describe("basePoints", () => {
  it("is fu × 2^(han + 2) up to 4 han", () => {
    expect(basePoints(1, 30)).toBe(240);
    expect(basePoints(2, 25)).toBe(400);
    expect(basePoints(3, 40)).toBe(1280);
    expect(basePoints(4, 30)).toBe(1920);
  });

  it("is never more than 2000 up to 4 han", () => {
    expect(basePoints(3, 70)).toBe(2000);
    expect(basePoints(4, 40)).toBe(2000);
    expect(basePoints(4, 110)).toBe(2000);
  });

  it("has fixed steps from 5 han, whatever the fu", () => {
    expect(basePoints(5, 20)).toBe(2000);
    expect(basePoints(6, 30)).toBe(3000);
    expect(basePoints(7, 30)).toBe(3000);
    expect(basePoints(8, 30)).toBe(4000);
    expect(basePoints(10, 30)).toBe(4000);
    expect(basePoints(11, 30)).toBe(6000);
    expect(basePoints(12, 30)).toBe(6000);
  });

  it("stops at 8000 for a normal hand", () => {
    expect(basePoints(13, 30)).toBe(8000);
    expect(basePoints(27, 30)).toBe(8000);
  });

  it("is 8000 for each yakuman", () => {
    expect(basePoints(13, 30, true)).toBe(8000);
    expect(basePoints(26, 30, true)).toBe(16000);
    expect(basePoints(39, 30, true)).toBe(24000);
    expect(basePoints(20, 30, true)).toBe(8000);
  });

  it("pays a yakuman that is worth less than 13 han like a normal hand", () => {
    expect(basePoints(6, 30, true)).toBe(3000);
  });
});

describe("ronPoints", () => {
  it("is 4 × base for a normal player, rounded up to 100", () => {
    expect(ronPoints(basePoints(1, 30), false)).toBe(1000);
    expect(ronPoints(basePoints(2, 25), false)).toBe(1600);
    expect(ronPoints(basePoints(3, 30), false)).toBe(3900);
    expect(ronPoints(basePoints(4, 30), false)).toBe(7700);
    expect(ronPoints(basePoints(5, 30), false)).toBe(8000);
    expect(ronPoints(basePoints(13, 30), false)).toBe(32000);
  });

  it("is 6 × base for the dealer", () => {
    expect(ronPoints(basePoints(1, 30), true)).toBe(1500);
    expect(ronPoints(basePoints(2, 30), true)).toBe(2900);
    expect(ronPoints(basePoints(4, 30), true)).toBe(11600);
    expect(ronPoints(basePoints(5, 30), true)).toBe(12000);
  });
});

describe("tsumoPoints", () => {
  it("makes the dealer pay double when somebody else wins", () => {
    expect(tsumoPoints(basePoints(1, 30), false)).toEqual({ dealer: 500, others: 300 });
    expect(tsumoPoints(basePoints(2, 20), false)).toEqual({ dealer: 700, others: 400 });
    expect(tsumoPoints(basePoints(4, 20), false)).toEqual({ dealer: 2600, others: 1300 });
    expect(tsumoPoints(basePoints(5, 30), false)).toEqual({ dealer: 4000, others: 2000 });
  });

  it("makes everybody pay double when the dealer wins", () => {
    expect(tsumoPoints(basePoints(1, 30), true)).toEqual({ dealer: 0, others: 500 });
    expect(tsumoPoints(basePoints(5, 30), true)).toEqual({ dealer: 0, others: 4000 });
  });
});

describe("yakuman in a reading", () => {
  it("is true only if the reading has a yakuman", () => {
    expect(winReadings(makeWin("ron", "222p 555s 999m 777m EE")).map((r) => r.yakuman)).toEqual([true]);
    expect(winReadings(makeWin("ron", "19m 19p 19s ESWNPFC C")).map((r) => r.yakuman)).toEqual([true]);
    expect(winReadings(makeWin("ron", "EE SS WW NN PP FF CC")).map((r) => r.yakuman)).toEqual([true]);
    expect(winReadings(makeWin("ron", "678m 456p 345m 88s 234s")).map((r) => r.yakuman)).toEqual([false]);
    expect(winReadings(makeWin("ron", "1133m 5577p 99s EENN")).map((r) => r.yakuman)).toEqual([false]);
  });

  it("is false if the yakuman is switched off", () => {
    const rules: YakuRules = {
      ...STANDARD_RULES,
      kokushi: { on: false, closed: 13, open: 0 },
      kokushi13: { on: false, closed: 26, open: 0 },
    };
    expect(winReadings(makeWin("ron", "19m 19p 19s ESWNPFC C"), rules).map((r) => r.yakuman)).toEqual([false]);
  });
});

describe("bestScore", () => {
  it("adds up the han and works out the fu and the base points", () => {
    // tanyao and pinfu
    expect(bestScore(makeWin("ron", "678m 456p 345m 88s 234s"))).toMatchObject({ han: 2, fu: 30, base: 480 });
    // tanyao, pinfu and tsumo
    expect(bestScore(makeWin("tsumo", "678m 456p 345m 88s 234s"))).toMatchObject({ han: 3, fu: 20, base: 640 });
  });

  it("gives back the reading as well", () => {
    const win = makeWin("ron", "678m 456p 345m 88s 234s");
    expect(bestScore(win)!.reading).toEqual(winReadings(win)[0]);
  });

  it("picks the reading that is worth the most", () => {
    // ryanpeikou (3 han, 40 fu) is worth more than seven pairs (2 han, 25 fu)
    expect(bestScore(makeWin("ron", "223344m 667788p EE"))).toMatchObject({ han: 3, fu: 40, base: 1280 });
    // three triplets with sanankou (2 han, 50 fu) are worth more than three runs with iipeikou
    expect(bestScore(makeWin("ron", "111222333m 456p 55p"))).toMatchObject({ han: 2, fu: 50, base: 800 });
  });

  it("is null for a hand without a yaku", () => {
    expect(bestScore(makeWin("ron", "456p 789s 234m EE", pon("9m")))).toBeNull();
  });

  it("uses the rules", () => {
    const win = makeWin("ron", "234m 456p 678s 55p", pon("3s"));
    expect(bestScore(win)).toMatchObject({ han: 1 });
    expect(bestScore(win, { ...STANDARD_RULES, tanyao: { on: true, closed: 1, open: 0 } })).toBeNull();
    expect(bestScore(win, { ...STANDARD_RULES, tanyao: { on: true, closed: 1, open: 5 } })).toMatchObject({ han: 5, base: 2000 });
  });

  it("counts yakuman", () => {
    expect(bestScore(makeWin("tsumo", "222p 555s 999m EE 777m"))).toMatchObject({ han: 13, base: 8000 });
    expect(bestScore(makeWin("ron", "222p 555s 999m 777m EE"))).toMatchObject({ han: 26, base: 16000 });
  });

  it("stops at one yakuman for a normal hand, however many han", () => {
    const rules: YakuRules = { ...STANDARD_RULES, tanyao: { on: true, closed: 30, open: 30 } };
    expect(bestScore(makeWin("ron", "678m 456p 345m 88s 234s"), rules)).toMatchObject({ han: 31, base: 8000 });
  });
});
