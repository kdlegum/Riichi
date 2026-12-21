// Spec for src/shanten.ts. Your job: make these pass.
//
// SHANTEN is how many tiles a hand is away from tenpai (ready to win).
//   -1  the hand is already complete (only possible with 14 tiles)
//    0  tenpai: one more tile wins
//    1  one tile away from tenpai ("1-shanten" / iishanten)
//    2  two tiles away, and so on
// Each "tile away" means: draw a useful tile, discard a useless one.
//
// Every hand gets three numbers, one per winning shape, and its shanten is
// the smallest of the three:
//   - seven pairs: 6 minus the number of pairs (but the seven pairs must be
//     seven DIFFERENT kinds of tile, so four of a kind counts as one pair).
//   - thirteen orphans: 13 minus how many of the 13 terminal/honour kinds
//     you hold, minus 1 more if you also hold a pair of one of them.
//   - standard (four sets + a pair): the hard one. Split the hand into
//       sets     complete runs or triplets (123m, EEE)
//       partials two tiles that want one more: a pair (55p), two in a row
//                (34s) or two with a gap (46s)
//       a pair   one pair set aside as the hand's pair
//     and then  shanten = 8 - 2*sets - partials - (1 if you set aside a pair)
//     You can only use 4 sets + partials in total (a hand only has room for
//     4 sets), so extra partials don't count.
//     Like step 2, there are many ways to split a hand, and you want the one
//     that gives the smallest number. Recursion again!
//
// These work on 13 tiles (between turns) and 14 tiles (just drew). With 14
// tiles the same formulas give the shanten you'd have after your best
// discard, which is handy.
//
// UKEIRE ("accepting tiles") is the list of tiles that would lower your
// shanten if you drew them, and how many copies of them are still out there
// (4 of each kind, minus the ones in your own hand). In tenpai, the ukeire
// is exactly your waits.
//
// discardOptions puts it together: for a 14-tile hand, what each possible
// discard leaves you with. This is the first brick of the post-game review.
//
// Tip: you'll want the 34-count array from win.ts. Export countTiles (or
// move it and tileToIndex into tiles.ts) instead of copying it.
//
// Suggested order: sevenPairsShanten, thirteenOrphansShanten (warm-ups),
// standardShanten (the real work), shanten, ukeire, discardOptions.
import { describe, expect, it } from "vitest";
import { parseHand } from "./hand.js";
import {
  discardOptions,
  sevenPairsShanten,
  shanten,
  standardShanten,
  thirteenOrphansShanten,
  ukeire,
} from "./shanten.js";

const h = parseHand;

describe("sevenPairsShanten", () => {
  it("is 0 with six pairs and a single (tenpai)", () => {
    expect(sevenPairsShanten(h("1133m 5577p 99s EE N"))).toBe(0);
  });

  it("is -1 with seven pairs", () => {
    expect(sevenPairsShanten(h("1133m 5577p 99s EENN"))).toBe(-1);
  });

  it("is 6 with no pairs at all", () => {
    expect(sevenPairsShanten(h("147m 258p 369s ESWN"))).toBe(6);
  });

  it("counts four of a kind as only one pair, dependent on quadChiitoiAllowed", () => {
    // Pairs: 11m (the four 1m count once), 22p, 33p, 55s, 77s = 5 pairs,
    // but only 6 different kinds in the hand. You need 7 kinds, so this is
    // 2-shanten, not 1-shanten.
    expect(sevenPairsShanten(h("1111m 2233p 5577s E"))).toBe(2);
    expect(sevenPairsShanten(h("1111m 2233p 5577s E"), true)).toBe(0);
  });

  it("counts a four of a kind as two pairs when quadChiitoiAllowed is true", () => {
    expect(sevenPairsShanten(h("111133m 5577p 99s EE"), true)).toBe(-1);
  });

  it("counts a four of a kind as only one pair when quadChiitoiAllowed is false", () => {
    expect(sevenPairsShanten(h("111133m 5577p 99s EE"), false)).toBe(1);
  });

  it("treats a red five as a plain five", () => {
    expect(sevenPairsShanten(h("1133m 50p 77p 99s EE N"))).toBe(0);
  });
});

describe("thirteenOrphansShanten", () => {
  it("is 0 with all thirteen and no pair (the 13-sided wait)", () => {
    expect(thirteenOrphansShanten(h("19m 19p 19s ESWNPFC"))).toBe(0);
  });

  it("is -1 with all thirteen plus a pair", () => {
    expect(thirteenOrphansShanten(h("19m 19p 19s ESWNPFC 1m"))).toBe(-1);
  });

  it("is 1 with twelve of them and a useless simple tile", () => {
    expect(thirteenOrphansShanten(h("19m 19p 19s ESWNPF 5m"))).toBe(1);
  });

  it("counts a pair of terminals or honours as one step closer", () => {
    // Eleven kinds plus a pair of E: 13 - 11 - 1 = 1
    expect(thirteenOrphansShanten(h("19m 19p 19s EESWNP 5m"))).toBe(1);
  });

  it("only counts one pair", () => {
    // Eleven kinds: 13 - 11 - 1 = 1 would need a pair of a terminal.
    // 55m is a pair, but not of a terminal or honour, so it does not help.
    expect(thirteenOrphansShanten(h("19m 19p 19s ESWNP 55m"))).toBe(2);
  });
});

describe("standardShanten", () => {
  describe("complete and tenpai hands", () => {
    it("is -1 for a complete hand", () => {
      expect(standardShanten(h("123m 456p 789s 234m 55p"))).toBe(-1);
    });

    it("is 0 waiting on a single tile for the pair (tanki)", () => {
      expect(standardShanten(h("123m 456p 789s EEE 5s"))).toBe(0);
    });

    it("is 0 waiting on either side of two in a row (ryanmen)", () => {
      expect(standardShanten(h("123m 456p 789s 11s 34s"))).toBe(0);
    });

    it("is 0 for nine gates", () => {
      expect(standardShanten(h("1112345678999m"))).toBe(0);
    });

    it("treats a red five as a plain five", () => {
      expect(standardShanten(h("123m 406p 789s 11s 34s"))).toBe(0);
    });
  });

  describe("further away", () => {
    it("is 1 with two sets, three partials and a pair", () => {
      // Sets 123m 456p, partials 13s 46s, pair EE, 7s left over:
      // 8 - 2*2 - 2 - 1 = 1
      expect(standardShanten(h("123m 456p 13s 46s 7s EE"))).toBe(1);
    });

    it("is 3 with one set and lots of partials", () => {
      // Best split: 345m (set) and 24p 68p 24s 79s (partials), 1m and E
      // left over. Only 3 partials fit next to 1 set: 8 - 2*1 - 3 - 0 = 3
      expect(standardShanten(h("1345m 2468p 2479s E"))).toBe(3);
    });

    it("is 8 for the worst possible hand (nothing fits together)", () => {
      expect(standardShanten(h("147m 258p 369s ESWN"))).toBe(8);
    });

    it("does not count more than 4 sets + partials", () => {
      // Six partials (12m 45m 78m 12p 45p 78p) but only room for four:
      // 8 - 0 - 4 - 0 = 4
      expect(standardShanten(h("12m 45m 78m 12p 45p 78p E"))).toBe(4);
    });
  });

  describe("tricky splits", () => {
    it("reads 11122233m as 111 222 33 (tenpai), not 123 123 12", () => {
      expect(standardShanten(h("11122233m 456p 99s"))).toBe(0);
    });

    it("reads 11223344m as 123 123 44, waiting with 56789p", () => {
      expect(standardShanten(h("11223344m 56789p"))).toBe(0);
    });

    it("may use 1123m as pair + run, not run + loose tile", () => {
      // 11m pair + 23m partial, or 123m set + 1m loose: both give 1-shanten
      // here, but your code has to try both to know.
      expect(standardShanten(h("1123m 456p 789s 11s E"))).toBe(1);
    });
  });

  describe("14 tiles", () => {
    it("gives the shanten after the best discard", () => {
      // Discard 9p and you're 1-shanten.
      expect(standardShanten(h("1245m 456p 789s 111s 9p"))).toBe(1);
    });
  });
});

describe("shanten", () => {
  it("picks the standard number when that is lowest", () => {
    expect(shanten(h("123m 456p 13s 46s 7s EE"))).toBe(1);
  });

  it("picks seven pairs when that is lowest", () => {
    // Standard says 3, seven pairs says 0.
    expect(standardShanten(h("11m 22p 33s 44m 55p 66s E"))).toBe(3);
    expect(shanten(h("11m 22p 33s 44m 55p 66s E"))).toBe(0);
  });

  it("picks thirteen orphans when that is lowest", () => {
    expect(shanten(h("19m 19p 19s ESWNPF 5m"))).toBe(1);
  });

  it("is never more than 6 for 13 tiles", () => {
    // Seven pairs can always be at most 6 away.
    expect(shanten(h("147m 258p 369s ESWN"))).toBe(6);
  });

  it("is -1 for any winning hand", () => {
    expect(shanten(h("123m 456p 789s 234m 55p"))).toBe(-1);
    expect(shanten(h("1133m 5577p 99s EENN"))).toBe(-1);
    expect(shanten(h("19m 19p 19s ESWNPFC 1m"))).toBe(-1);
  });
});

describe("ukeire", () => {
  // Tiles come back as plain tiles (no red fives), in sortHand order.
  // count = copies still unseen: 4 of each, minus the ones in your hand.

  it("gives both sides of a two-sided wait", () => {
    expect(ukeire(h("123m 456p 789s 11s 34s"))).toEqual({ tiles: ["2s", "5s"], count: 8 });
  });

  it("subtracts the copies you hold yourself", () => {
    // Waiting on 5s for the pair; you hold one 5s, so 3 are left.
    expect(ukeire(h("123m 456p 789s EEE 5s"))).toEqual({ tiles: ["5s"], count: 3 });
  });

  it("finds both ends of 3456s (nobetan)", () => {
    // 3s + 456s, or 345s + 6s. You hold one of each, so 3 + 3 = 6.
    expect(ukeire(h("3456s 123m 456p 789p"))).toEqual({ tiles: ["3s", "6s"], count: 6 });
  });

  it("finds all nine waits of nine gates", () => {
    expect(ukeire(h("1112345678999m"))).toEqual({
      tiles: ["1m", "2m", "3m", "4m", "5m", "6m", "7m", "8m", "9m"],
      count: 23,
    });
  });

  it("finds a seven pairs wait", () => {
    expect(ukeire(h("1133m 5577p 99s EE N"))).toEqual({ tiles: ["N"], count: 3 });
  });

  it("finds the thirteen-sided wait", () => {
    expect(ukeire(h("19m 19p 19s ESWNPFC"))).toEqual({
      tiles: ["1m", "9m", "1p", "9p", "1s", "9s", "E", "S", "W", "N", "P", "F", "C"],
      count: 39,
    });
  });

  it("lists the tiles that move a 1-shanten hand to tenpai", () => {
    expect(ukeire(h("123m 456p 789s 11s 3s 9p"))).toEqual({
      tiles: ["7p", "8p", "9p", "1s", "2s", "3s", "4s", "5s"],
      count: 28,
    });
  });

  it("is empty when you hold all four of the only tile you wait on", () => {
    // Shanten says tenpai (waiting on 1m), but every 1m is in your hand.
    expect(shanten(h("1111m 222p 333s EEE"))).toBe(0);
    expect(ukeire(h("1111m 222p 333s EEE"))).toEqual({ tiles: [], count: 0 });
  });

  it("counts a red five in your hand as a copy of that five", () => {
    expect(ukeire(h("123m 406p 789s 11s 34s"))).toEqual({ tiles: ["2s", "5s"], count: 8 });
  });

  it("only takes 13 tiles", () => {
    expect(() => ukeire(h("123m 456p 789s 234m 55p"))).toThrow();
  });
});

describe("discardOptions", () => {
  // Returns one option per different tile in the hand (a red five is a
  // different option from a plain five, because it's worth more).
  // Sorted best first: lowest shanten, then most ukeire, then a plain five
  // before a red five (keep the red one), then sortHand order.

  it("puts the useless tile first", () => {
    const options = discardOptions(h("1245m 456p 789s 111s 9p"));
    expect(options[0]).toEqual({
      discard: "9p",
      shanten: 1,
      ukeire: { tiles: ["1m", "2m", "3m", "4m", "5m", "6m"], count: 20 },
    });
  });

  it("prefers more ukeire when the shanten is the same", () => {
    // Every one of these keeps the hand 1-shanten; dropping E keeps the
    // most tiles that help.
    const options = discardOptions(h("E 1123m 456p 789s 11s 9p"));
    expect(options.map((o) => [o.discard, o.shanten, o.ukeire.count]).slice(0, 3)).toEqual([
      ["E", 1, 25],
      ["9p", 1, 17],
      ["1m", 1, 16],
    ]);
  });

  it("lists each different tile once", () => {
    const options = discardOptions(h("1245m 456p 789s 111s 9p"));
    expect(options.map((o) => o.discard).toSorted()).toEqual(
      ["1m", "1s", "2m", "4m", "4p", "5m", "5p", "6p", "7s", "8s", "9p", "9s"],
    );
  });

  it("keeps a red five and a plain five as separate options", () => {
    const options = discardOptions(h("1245m 456p 789s 50s 9p E"));
    const discards = options.map((o) => o.discard);
    expect(discards).toContain("5s");
    expect(discards).toContain("5sr");
  });

  it("throws the plain five before the red five when they tie", () => {
    const discards = discardOptions(h("1245m 456p 789s 50s 9p E")).map((o) => o.discard);
    expect(discards.indexOf("5s")).toBeLessThan(discards.indexOf("5sr"));
  });

  it("breaks other ties in sortHand order", () => {
    // E, N and C are all equally useless here.
    const options = discardOptions(h("123m 456p 789s 11s ENC"));
    expect(options.slice(0, 3).map((o) => o.discard)).toEqual(["E", "N", "C"]);
  });

  it("only takes 14 tiles", () => {
    expect(() => discardOptions(h("123m 456p 789s 11s 34s"))).toThrow();
  });
});
