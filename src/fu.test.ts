// Spec for src/fu.ts. Your job: make these pass, one group at a time.
//
// FU are the small points of a hand. Together with the han they decide the score. You
// add them up from the parts of the hand, then round up to the next 10.
//
//   Base                                20
//   Closed hand won by ron             +10
//   Won by tsumo                       +2     (open or closed)
//
//   Pair of dragons                    +2
//   Pair of your own wind              +2
//   Pair of the round's wind           +2     (so 4 if it's both)
//
//   Triplets                         2 to 8    1, 9 or honour
//     open                             +2      +4
//     concealed                        +4      +8
//     open or added kan                +8      +16
//     closed kan                       +16     +32
//   A triplet finished by a ron counts as open, unless the ron tile could have
//   finished a run instead: the same rule as in countAnko. Runs are worth nothing.
//
//   Wait in the middle, at the edge
//   or on the pair                     +2     (if the winning tile fits in more than one
//                                              place, one of these is enough. But a hand
//                                              with pinfu never gets this.)
//
// Three exceptions:
//
//   - Pinfu by tsumo doesn't get the +2 for tsumo, so it's always 20.
//   - Seven pairs is always 25, and that isn't rounded.
//   - An open hand that only has 20 becomes 30.
//
// New file, src/fu.ts:
//
//   countFu(win: Win, reading: Reading): number
//       The fu before rounding. The first exception and the 25 belong here.
//       Whether the hand has pinfu is in reading.yaku.
//
//   fuOf(win: Win, reading: Reading): number
//       The final fu: rounded up, with the last two exceptions.
//
// `reading` is one of the answers from winReadings. (Yakuman don't use fu, so it doesn't
// matter what they get.)
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { countFu, fuOf } from "./fu.js";
import { parseHand } from "./hand.js";
import { STANDARD_RULES, type YakuRules } from "./rules.js";
import type { Tile } from "./tiles.js";
import { winReadings, type Reading, type Win } from "./yaku.js";

const pon = (tile: Tile): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from: 1 });
const chi = (called: Tile, ...consumed: Tile[]): Meld => ({ type: "chi", called, consumed, from: 3 });
const openKan = (tile: Tile): Meld => ({ type: "openKan", called: tile, consumed: [tile, tile, tile], from: 1 });
const addedKan = (tile: Tile): Meld => ({ type: "addedKan", called: tile, consumed: [tile, tile, tile], from: 1 });
const closedKan = (tile: Tile): Meld => ({ type: "closedKan", consumed: [tile, tile, tile, tile] });

// Two called runs, to make a hand open. They aren't worth any fu.
const RUNS = [chi("2s", "3s", "4s"), chi("6p", "7p", "8p")];

// The last tile written is the winning tile. You are North, in the South round, unless
// a test says something else.
function read(how: "ron" | "tsumo", handText: string, melds: Meld[], winds: [Tile, Tile] = ["N", "S"], rules?: YakuRules): [Win, Reading] {
  const hand = parseHand(handText);
  const win: Win = { hand, melds, seatWind: winds[0], roundWind: winds[1], winningTile: hand.at(-1)!, tsumo: how === "tsumo" };
  const all = winReadings(win, rules);
  expect(all).toHaveLength(1);
  return [win, all[0]!];
}

const fu = (how: "ron" | "tsumo", handText: string, ...melds: Meld[]) => countFu(...read(how, handText, melds));
const rounded = (how: "ron" | "tsumo", handText: string, ...melds: Meld[]) => fuOf(...read(how, handText, melds));

describe("base", () => {
  it("is 20 for an open hand with only runs, won by ron", () => {
    expect(fu("ron", "EE 234m", ...RUNS, chi("5m", "6m", "7m"))).toBe(20);
  });

  it("adds 2 for a tsumo", () => {
    expect(fu("tsumo", "EE 234m", ...RUNS, chi("5m", "6m", "7m"))).toBe(22);
  });

  it("adds 10 for a closed hand won by ron, but not by tsumo", () => {
    // Both have 2 more for a wait in the middle.
    expect(fu("ron", "567m 456p 789s EE 243s")).toBe(32);
    expect(fu("tsumo", "567m 456p 789s EE 243s")).toBe(24);
  });

  it("is 30 for a pinfu ron and 20 for a pinfu tsumo", () => {
    expect(fu("ron", "567m 456p 789s EE 234s")).toBe(30);
    expect(fu("tsumo", "567m 456p 789s EE 234s")).toBe(20);
  });

  it("gives the 2 for tsumo if pinfu is switched off", () => {
    const rules: YakuRules = { ...STANDARD_RULES, pinfu: { on: false, closed: 1, open: 0 } };
    expect(countFu(...read("tsumo", "567m 456p 789s EE 234s", [], ["N", "S"], rules))).toBe(22);
  });

  it("is 25 for seven pairs, by ron or tsumo", () => {
    expect(fu("ron", "1133m 5577p 99s EENN")).toBe(25);
    expect(fu("tsumo", "1133m 5577p 99s EENN")).toBe(25);
  });
});

describe("pair", () => {
  it("adds 2 for dragons, your wind or the round's wind", () => {
    expect(fu("ron", "CC 567m 234m", ...RUNS)).toBe(22);
    expect(fu("ron", "NN 567m 234m", ...RUNS)).toBe(22);
    expect(fu("ron", "SS 567m 234m", ...RUNS)).toBe(22);
  });

  it("adds 4 if your wind is also the round's wind", () => {
    expect(countFu(...read("ron", "EE 567m 234m", RUNS, ["E", "E"]))).toBe(24);
  });

  it("adds nothing for other pairs", () => {
    expect(fu("ron", "WW 567m 234m", ...RUNS)).toBe(20);
    expect(fu("ron", "99s 567m 234m", ...RUNS)).toBe(20);
  });
});

describe("triplets", () => {
  it("adds 2 or 4 for a pon", () => {
    expect(fu("ron", "EE 234m", ...RUNS, pon("5p"))).toBe(22);
    expect(fu("ron", "EE 234m", ...RUNS, pon("9p"))).toBe(24);
    expect(fu("ron", "EE 234m", ...RUNS, pon("W"))).toBe(24);
  });

  it("adds 4 or 8 for a concealed triplet", () => {
    expect(fu("ron", "EE 555p 234m", ...RUNS)).toBe(24);
    expect(fu("ron", "EE 999p 234m", ...RUNS)).toBe(28);
    expect(fu("ron", "EE WWW 234m", ...RUNS)).toBe(28);
  });

  it("adds 8 or 16 for an open or added kan", () => {
    expect(fu("ron", "EE 234m", ...RUNS, openKan("5p"))).toBe(28);
    expect(fu("ron", "EE 234m", ...RUNS, addedKan("5p"))).toBe(28);
    expect(fu("ron", "EE 234m", ...RUNS, openKan("W"))).toBe(36);
    expect(fu("ron", "EE 234m", ...RUNS, addedKan("W"))).toBe(36);
  });

  it("adds 16 or 32 for a closed kan", () => {
    expect(fu("ron", "EE 234m", ...RUNS, closedKan("5p"))).toBe(36);
    expect(fu("ron", "EE 234m", ...RUNS, closedKan("9p"))).toBe(52);
  });

  it("counts a triplet finished by a ron as open, but not one finished by tsumo", () => {
    expect(fu("ron", "EE 234m 555p", ...RUNS)).toBe(22);
    expect(fu("ron", "EE 234m 550p", ...RUNS)).toBe(22);
    expect(fu("ron", "EE 234m 999p", ...RUNS)).toBe(24);
    expect(fu("tsumo", "EE 234m 555p", ...RUNS)).toBe(26); // 20 + 2 for tsumo + 4
  });

  it("only counts the finished one as open", () => {
    expect(fu("ron", "EE 222m 555p", ...RUNS)).toBe(26); // 20 + 4 + 2
  });

  it("counts the triplet as concealed if the ron tile could have finished a run", () => {
    // You had 67m and 888m, and won on the fourth 8m.
    expect(fu("ron", "EE 67m 8888m", ...RUNS)).toBe(24);
  });

  it("adds up every triplet", () => {
    // 20 + 10 for a closed ron + 4 + 8 + 32 + 0 for the run + 2 for the wait on the pair
    expect(fu("ron", "222m 999p 456s EE", closedKan("W"))).toBe(76);
  });
});

describe("wait", () => {
  it("adds nothing for a two-sided wait, or a wait on two pairs", () => {
    expect(fu("ron", "EE 567m 342m", ...RUNS)).toBe(20);
    expect(fu("ron", "EE 567m 222m", ...RUNS)).toBe(22); // only the open triplet
  });

  it("adds 2 for a wait in the middle", () => {
    expect(fu("ron", "EE 567m 243m", ...RUNS)).toBe(22);
  });

  it("adds 2 for a wait at the edge", () => {
    expect(fu("ron", "EE 567m 123m", ...RUNS)).toBe(22);
    expect(fu("ron", "EE 456m 897m", ...RUNS)).toBe(22);
  });

  it("adds 2 for a wait on the pair, also with a red five", () => {
    expect(fu("ron", "567m 234m EE", ...RUNS)).toBe(22);
    expect(fu("ron", "678m 234m 50s", ...RUNS)).toBe(22);
  });

  it("adds 2 for a red five in the middle", () => {
    expect(fu("ron", "EE 567m 460s", ...RUNS)).toBe(22);
  });

  it("adds 2 if at least one way to finish the hand was a bad wait", () => {
    // 3m finishes 123m from 12m, or 345m from 45m.
    expect(fu("ron", "EE 123m 453m", ...RUNS)).toBe(22);
    // 4m finishes the pair, or 456m from 56m.
    expect(fu("ron", "456m 44m", ...RUNS, chi("7s", "8s", "9s"))).toBe(22);
  });
});

describe("wait with pinfu", () => {
  it("adds nothing if the hand has pinfu, even if a bad wait would fit too", () => {
    // The same 3m as above, but in a closed hand: 345m from 45m makes it pinfu.
    expect(fu("ron", "567p 456s EE 123m 453m")).toBe(30);
    expect(fu("tsumo", "567p 456s EE 123m 453m")).toBe(20);
  });
});

describe("fuOf", () => {
  it("rounds up to the next 10", () => {
    expect(rounded("ron", "567m 456p 789s EE 243s")).toBe(40); // 32
    expect(rounded("tsumo", "567m 456p 789s EE 243s")).toBe(30); // 24
    expect(rounded("ron", "222m 999p 456s EE", closedKan("W"))).toBe(80); // 76
  });

  it("leaves a number that is already round", () => {
    expect(rounded("ron", "567m 456p 789s EE 234s")).toBe(30);
  });

  it("is 20 for a pinfu tsumo", () => {
    expect(rounded("tsumo", "567m 456p 789s EE 234s")).toBe(20);
  });

  it("is 25 for seven pairs", () => {
    expect(rounded("ron", "1133m 5577p 99s EENN")).toBe(25);
  });

  it("is 30 for an open hand that only has 20", () => {
    expect(rounded("ron", "EE 234m", ...RUNS, chi("5m", "6m", "7m"))).toBe(30);
  });
});
