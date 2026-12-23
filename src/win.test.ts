// Spec for src/win.ts. Your job: make these pass.
//
// A winning hand is 14 tiles in one of three shapes:
//   1. Standard: four sets plus one pair. A set is a run (three in a row in
//      one suit, like 345p) or a triplet (three the same, like EEE).
//   2. Seven pairs (chiitoitsu): seven different pairs.
//   3. Thirteen orphans (kokushi): one of each terminal and honour, plus one
//      extra copy of any of them.
//
// Called sets (melds) are already finished, so they aren't part of `hand`. Pass
// how many there are as meldCount, and the hand is 3 tiles shorter for each:
// 14 tiles with none, 11 with one, 8 with two, 5 with three, 2 with four.
//
// A red five counts as a plain five for the shape of a hand.
//
// Suggested order: isSevenPairs, isThirteenOrphans, then isStandardWin
// (the one that needs recursion), then isWinningHand.
import { describe, expect, it } from "vitest";
import { parseHand } from "./hand.js";
import { isSevenPairs, isStandardWin, isThirteenOrphans, isWinningHand, waits } from "./win.js";

const h = parseHand;

describe("isSevenPairs", () => {
  it("accepts seven different pairs", () => {
    expect(isSevenPairs(h("1133m 5577p 99s EENN"))).toBe(true);
  });

  it("treats a red five as a plain five", () => {
    expect(isSevenPairs(h("1133m 50p 77p 99s EENN"))).toBe(true);
  });

  it("does not count four of a kind as two pairs if quadChiitoiAllowed is false and does otherwise", () => {
    expect(isSevenPairs(h("111133m 5577p 99s EE"), false)).toBe(false);
    expect(isSevenPairs(h("111133m 5577p 99s EE"), true)).toBe(true);
  });

  it("rejects six pairs and two odd tiles", () => {
    expect(isSevenPairs(h("1133m 5577p 99s EE NC"))).toBe(false);
  });

  it("rejects a hand that is not 14 tiles", () => {
    expect(isSevenPairs(h("1133m 5577p 99s EE"))).toBe(false);
  });
});

describe("isThirteenOrphans", () => {
  it("accepts one of each terminal and honour plus one extra", () => {
    expect(isThirteenOrphans(h("19m 19p 19s ESWNPFC 9s"))).toBe(true);
  });

  it("accepts the extra tile being an honour", () => {
    expect(isThirteenOrphans(h("19m 19p 19s ESWNPFC C"))).toBe(true);
  });

  it("rejects a hand missing one of the thirteen", () => {
    // No north wind; two 1m instead.
    expect(isThirteenOrphans(h("119m 19p 19s ESWPFC 9s"))).toBe(false);
  });

  it("rejects a simple tile instead of the extra copy", () => {
    expect(isThirteenOrphans(h("19m 19p 19s ESWNPFC 5s"))).toBe(false);
  });

  it("rejects a hand that is not 14 tiles", () => {
    expect(isThirteenOrphans(h("19m 19p 19s ESWNPFC"))).toBe(false);
  });
});

describe("isStandardWin", () => {
  describe("easy shapes", () => {
    it("accepts four runs and a pair", () => {
      expect(isStandardWin(h("123m 456p 789s 234m 55p"))).toBe(true);
    });

    it("accepts four triplets and a pair", () => {
      expect(isStandardWin(h("111m 222p 333s EEE NN"))).toBe(true);
    });

    it("does not care what order the tiles come in", () => {
      expect(isStandardWin(h("5p N 3m E 1m 2m 4p 6p 9s 8s 7s N EE"))).toBe(true);
    });

    it("treats a red five as a plain five", () => {
      expect(isStandardWin(h("340m 406p 789s 111s 99m"))).toBe(true);
    });
  });

  describe("things that are not sets", () => {
    it("rejects a hand with no pair", () => {
      expect(isStandardWin(h("123m 456p 789s 234m E S"))).toBe(false);
    });

    it("rejects runs made of honours", () => {
      expect(isStandardWin(h("123m 456p 789s ESW 11m"))).toBe(false);
    });

    it("rejects runs that cross suits", () => {
      expect(isStandardWin(h("89m 1p 234m 456p 789s 11s"))).toBe(false);
    });

    it("rejects runs that wrap from 9 back to 1", () => {
      expect(isStandardWin(h("891m 234m 456p 789s 11s"))).toBe(false);
    });

    it("rejects a hand that is not 14 tiles", () => {
      expect(isStandardWin(h("123m 456p 789s 234m 5p"))).toBe(false);
    });
  });

  describe("tricky shapes (a greedy guess goes wrong here)", () => {
    it("finds the pair when a triplet looks tempting: 11123m", () => {
      // 111 as a triplet leaves 23, which is stuck. The answer is 11 + 123.
      expect(isStandardWin(h("11123m 456p 789s EEE"))).toBe(true);
    });

    it("reads 112233m as three runs, not three pairs", () => {
      expect(isStandardWin(h("112233m 456p 789s 11s"))).toBe(true);
    });

    it("splits four of a kind into a pair and part of runs: 11112233m", () => {
      expect(isStandardWin(h("11112233m 456p 789s"))).toBe(true);
    });

    it("solves nine gates (1112345678999m + any)", () => {
      expect(isStandardWin(h("11123455678999m"))).toBe(true);
      expect(isStandardWin(h("11112345678999m"))).toBe(true);
      expect(isStandardWin(h("11123456789999m"))).toBe(true);
    });

    it("rejects a hand one tile away from winning", () => {
      // Waiting on 3m or 6m, but drew a 9p.
      expect(isStandardWin(h("1245m 456p 789s 111s 9p"))).toBe(false);
    });
  });
});

describe("isWinningHand", () => {
  it("accepts a standard hand", () => {
    expect(isWinningHand(h("123m 456p 789s 234m 55p"))).toBe(true);
  });

  it("accepts seven pairs", () => {
    expect(isWinningHand(h("1133m 5577p 99s EENN"))).toBe(true);
  });

  it("accepts thirteen orphans", () => {
    expect(isWinningHand(h("19m 19p 19s ESWNPFC 1m"))).toBe(true);
  });

  it("accepts a hand that is both standard and seven pairs", () => {
    expect(isWinningHand(h("112233m 445566p 77s"))).toBe(true);
  });

  it("rejects a hand that is none of them", () => {
    expect(isWinningHand(h("1245m 456p 789s 111s 9p"))).toBe(false);
  });
});

describe("with melds", () => {
  it("needs one set fewer in the hand for each meld", () => {
    expect(isStandardWin(h("123m 456p 789s 55p"), 1)).toBe(true);
    expect(isStandardWin(h("123m 456p 55p"), 2)).toBe(true);
    expect(isStandardWin(h("123m 55p"), 3)).toBe(true);
    expect(isStandardWin(h("55p"), 4)).toBe(true);
  });

  it("still needs the rest of the hand to fit together", () => {
    expect(isStandardWin(h("124m 55p"), 3)).toBe(false);
    expect(isStandardWin(h("5p 6p"), 4)).toBe(false);
  });

  it("rejects a hand of the wrong size for that many melds", () => {
    expect(isStandardWin(h("123m 55p"))).toBe(false);
    expect(isStandardWin(h("123m 456p 789s 234m 55p"), 1)).toBe(false);
  });

  it("works through isWinningHand too", () => {
    expect(isWinningHand(h("123m 456p 789s 55p"), 1)).toBe(true);
    expect(isWinningHand(h("123m 456p 789s 55p"))).toBe(false);
  });

  it("never counts seven pairs or thirteen orphans, which must be closed", () => {
    expect(isWinningHand(h("1133m 5577p 99s E"), 1)).toBe(false);
    expect(isWinningHand(h("1133m 5577p 99s EENN"), 1)).toBe(false);
    expect(isWinningHand(h("19m 19p 19s ESWNPFC 1m"), 1)).toBe(false);
  });
});

// ------------------------------------------------- step 6: waits ----
//
// waits(hand, meldCount) takes a hand that is one tile SHORT of winning (13
// tiles, or 3 fewer for each meld) and returns every kind of tile that would
// complete it, in TILE_KINDS order. An empty list means the hand isn't tenpai.
// A five you're waiting for is always listed as the plain one.
//
// This is only about the SHAPE of the hand. A wait is listed even if no copies
// are left to draw, because all four are in ponds, melds or your own hand.
// Counting how many are left is a separate job, for later.
describe("waits", () => {
  it("finds both ends of an open run", () => {
    expect(waits(h("23m 456p 789s EEE 55s"))).toEqual(["1m", "4m"]);
  });

  it("finds either pair to become a triplet", () => {
    expect(waits(h("11m 456p 789s EEE 55s"))).toEqual(["1m", "5s"]);
  });

  it("finds a single tile waiting for its pair", () => {
    expect(waits(h("123m 456p 789s EEE C"))).toEqual(["C"]);
  });

  it("is empty when the hand isn't one tile away", () => {
    expect(waits(h("1199m 1199p 19s SWP"))).toEqual([]);
  });

  it("finds all nine waits of nine gates", () => {
    expect(waits(h("1112345678999m"))).toEqual(["1m", "2m", "3m", "4m", "5m", "6m", "7m", "8m", "9m"]);
  });

  it("works for seven pairs and thirteen orphans", () => {
    expect(waits(h("1133m 5577p 99s EE N"))).toEqual(["N"]);
    expect(waits(h("19m 19p 19s ESWNPFC"))).toHaveLength(13);
  });

  it("works with melds", () => {
    expect(waits(h("23m 456p 789s 55s"), 1)).toEqual(["1m", "4m"]);
    expect(waits(h("C"), 4)).toEqual(["C"]);
  });

  it("lists a wait even when you hold all four copies yourself", () => {
    expect(waits(h("1111m 234p 567s 789s"))).toEqual(["1m"]);
  });
});
