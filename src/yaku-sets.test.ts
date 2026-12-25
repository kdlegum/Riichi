// Spec for the next yaku in src/yaku.ts. Your job: make these pass, one group at
// a time. These depend on HOW a hand splits into sets.
//
//                    closed   open
//   iipeikou            1       -    the same run twice (223344m)
//   ryanpeikou          3       -    two pairs of the same run (223344m 667788p),
//                                    instead of iipeikou
//   sanshoku            2       1    the same run in all three suits (234m 234p 234s)
//   ittsuu              2       1    123, 456 and 789 in one suit
//   toitoi              2       2    four triplets and no runs
//   sanshokuDoukou      2       2    the same triplet in all three suits
//                                    (222m 222p 222s)
//
// "-" means that an open hand can't have it.
//
// Add the names to YakuName, and in src/yaku.ts:
//
//   meldSet(meld: Meld): HandSet
//       A meld as a set, so that melds and the sets from splitHand can go in
//       one list. Any kan counts as a triplet. A red five becomes a plain five,
//       just like in splitHand.
//
//   setYaku(win: Win, split: HandSplit): Yaku[]
//       Every yaku from the table that the hand has when it is read this way, in
//       any order. `split` is one of the answers from splitHand, so it only has
//       the sets in the hand: the melds are in `win`.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { splitHand } from "./split.js";
import type { Tile } from "./tiles.js";
import { meldSet, setYaku } from "./yaku.js";

const pon = (tile: Tile): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from: 1 });
const chi = (called: Tile, ...consumed: Tile[]): Meld => ({ type: "chi", called, consumed, from: 3 });
const openKan = (tile: Tile): Meld => ({ type: "openKan", called: tile, consumed: [tile, tile, tile], from: 1 });
const closedKan = (tile: Tile): Meld => ({ type: "closedKan", consumed: [tile, tile, tile, tile] });

// The yaku for every way to read the hand, each as { name: han }.
function readings(handText: string, ...melds: Meld[]): Record<string, number>[] {
  const hand = parseHand(handText);
  return splitHand(hand, melds.length).map((split) =>
    Object.fromEntries(setYaku({ hand, melds }, split).map(({ name, han }) => [name, han])),
  );
}

// The same, for a hand that can only be read one way.
function yaku(handText: string, ...melds: Meld[]): Record<string, number> {
  const all = readings(handText, ...melds);
  expect(all).toHaveLength(1);
  return all[0]!;
}

describe("meldSet", () => {
  it("turns a pon into a triplet", () => {
    expect(meldSet(pon("E"))).toEqual({ type: "triplet", tile: "E" });
  });

  it("turns every kind of kan into a triplet", () => {
    expect(meldSet(openKan("3p"))).toEqual({ type: "triplet", tile: "3p" });
    expect(meldSet(closedKan("3p"))).toEqual({ type: "triplet", tile: "3p" });
  });

  it("turns a chi into a run, starting at its lowest tile", () => {
    expect(meldSet(chi("3m", "4m", "5m"))).toEqual({ type: "run", tile: "3m" });
    expect(meldSet(chi("4m", "3m", "5m"))).toEqual({ type: "run", tile: "3m" });
    expect(meldSet(chi("5m", "3m", "4m"))).toEqual({ type: "run", tile: "3m" });
  });

  it("gives plain fives", () => {
    expect(meldSet(chi("5sr", "6s", "7s"))).toEqual({ type: "run", tile: "5s" });
    expect(meldSet(pon("5sr"))).toEqual({ type: "triplet", tile: "5s" });
    expect(meldSet({ type: "closedKan", consumed: ["5sr", "5s", "5s", "5s"] })).toEqual({ type: "triplet", tile: "5s" });
  });
});

describe("iipeikou", () => {
  it("is 1 han for the same run twice", () => {
    expect(yaku("223344m 456p 789s EE")).toEqual({ iipeikou: 1 });
  });

  it("isn't there in an open hand", () => {
    expect(yaku("223344m 456p EE", chi("9s", "7s", "8s"))).toEqual({});
  });

  it("is still there with a closed kan", () => {
    expect(yaku("223344m 456p EE", closedKan("9s"))).toEqual({ iipeikou: 1 });
  });

  it("isn't there for the same numbers in two suits", () => {
    expect(yaku("234m 234p 789s 678s EE")).toEqual({});
  });
});

describe("ryanpeikou", () => {
  it("is 3 han for two pairs of the same run, instead of iipeikou", () => {
    expect(yaku("223344m 667788p EE")).toEqual({ ryanpeikou: 3 });
  });

  it("isn't there in a hand with only one pair of runs", () => {
    expect(yaku("223344m 678p 789p EE")).toEqual({ iipeikou: 1 });
  });

  it("counts the same run four times as two pairs", () => {
    const all = readings("111122223333m EE");
    expect(all).toHaveLength(2);
    expect(all).toContainEqual({ ryanpeikou: 3 }); // 123m four times
    expect(all).toContainEqual({}); // 111m 222m 333m 123m
  });
});

describe("sanshoku", () => {
  it("is 2 han for the same run in all three suits", () => {
    expect(yaku("234m 234p 234s 789s EE")).toEqual({ sanshoku: 2 });
  });

  it("is 1 han in an open hand, and counts called runs", () => {
    expect(yaku("234m 234p 789s EE", chi("3s", "2s", "4s"))).toEqual({ sanshoku: 1 });
    expect(yaku("234m 234p 234s EE", pon("9s"))).toEqual({ sanshoku: 1 });
  });

  it("works with red fives", () => {
    expect(yaku("567m 067p 789m EE", chi("5sr", "6s", "7s"))).toEqual({ sanshoku: 1 });
  });

  it("isn't there with only two suits, or different numbers", () => {
    expect(yaku("234m 234p 345s 789s EE")).toEqual({});
  });
});

describe("ittsuu", () => {
  it("is 2 han for 123, 456 and 789 in one suit", () => {
    expect(yaku("123p 456p 789p 234s EE")).toEqual({ ittsuu: 2 });
  });

  it("is 1 han in an open hand, and counts called runs", () => {
    expect(yaku("123p 789p 234s EE", chi("5pr", "4p", "6p"))).toEqual({ ittsuu: 1 });
  });

  it("isn't there across different suits", () => {
    expect(yaku("123p 456s 789p 234s EE")).toEqual({});
  });

  it("isn't there for other runs that cover 1 to 9", () => {
    expect(yaku("123p 345p 678p 789p EE")).toEqual({});
  });
});

describe("toitoi", () => {
  it("is 2 han for four triplets", () => {
    expect(yaku("222m 444p 999s EE", pon("7m"))).toEqual({ toitoi: 2 });
  });

  it("counts kans as triplets", () => {
    expect(yaku("222m 444p EE", openKan("7m"), closedKan("9s"))).toEqual({ toitoi: 2 });
  });

  it("isn't there with a run in the hand or in a meld", () => {
    expect(yaku("222m 456p 999s EE", pon("7m"))).toEqual({});
    expect(yaku("222m 444p 999s EE", chi("3s", "1s", "2s"))).toEqual({});
  });
});

describe("sanshokuDoukou", () => {
  it("is 2 han for the same triplet in all three suits, open or closed", () => {
    expect(yaku("222m 222p 222s 789s EE")).toEqual({ sanshokuDoukou: 2 });
    expect(yaku("222m 222p 789s EE", pon("2s"))).toEqual({ sanshokuDoukou: 2 });
  });

  it("can come together with toitoi", () => {
    expect(yaku("222m 222p EE", pon("2s"), pon("9m"))).toEqual({ sanshokuDoukou: 2, toitoi: 2 });
  });

  it("doesn't mix up honours with numbers", () => {
    expect(yaku("111m 111p EEE 789s CC")).toEqual({});
  });

  it("doesn't mix up runs and triplets", () => {
    expect(yaku("222m 222p 234s 789s EE")).toEqual({});
  });
});

describe("hands with more than one reading", () => {
  it("gives each reading its own yaku", () => {
    const closed = readings("111222333m 456p EE");
    expect(closed).toHaveLength(2);
    expect(closed).toContainEqual({}); // three triplets and a run
    expect(closed).toContainEqual({ iipeikou: 1 }); // 123m three times

    const open = readings("111222333m EE", pon("5p"));
    expect(open).toHaveLength(2);
    expect(open).toContainEqual({ toitoi: 2 });
    expect(open).toContainEqual({}); // 123m three times, but open
  });
});
