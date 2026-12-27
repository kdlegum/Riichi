// Spec for the next yaku in src/yaku.ts. Your job: make these pass, one group at
// a time. These depend on HOW you won, so Win gets two more fields:
//
//   winningTile: Tile     the tile you won on. It is in `hand` as well.
//   tsumo: boolean        true if you drew it, false if it was a ron
//
//                 closed   open
//   pinfu            1       -    four runs, won on a two-sided wait, with a pair
//                                 that isn't a dragon, your wind or the round's wind
//   sanankou         2       2    exactly three concealed triplets
//   tsumo            1       -    a closed hand that wins by tsumo
//   chiitoitsu       2       -    seven pairs
//
// PINFU's two-sided wait means you had two tiles next to each other, and a tile at
// either end would have made a run: 34s waits for 2s and 5s. These don't count:
//
//   24s (only 3s)     12s (only 3s)     89s (only 7s)     a wait on the pair
//
// Sometimes the winning tile could belong to more than one run. One of them being
// two-sided is enough.
//
// SANANKOU's concealed triplets are the ones made without help from anyone:
//
//   - A closed kan counts. A pon, open kan or added kan doesn't.
//   - A triplet finished by a ron doesn't count, but one finished by a tsumo does.
//   - If the ron tile is also in one of the hand's runs, then it finished the run,
//     and the triplet does count.
//
// Where they go:
//
//   pinfu and sanankou in setYaku
//   tsumo in tileYaku, because it doesn't matter how the hand splits
//   chiitoitsu in a new function that puts everything together:
//
//     type Reading = { split: HandSplit | null; yaku: Yaku[] }
//
//     winReadings(win: Win): Reading[]
//         Every way to read the hand, with all the yaku it has when read that
//         way: the ones from tileYaku as well as the ones from setYaku.
//         Seven pairs is a reading too. It has no split, so that's null.
//         (Thirteen orphans comes with the yakuman: see yakuman.test.ts.)
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { splitHand } from "./split.js";
import type { Tile } from "./tiles.js";
import { setYaku, tileYaku, winReadings, type Win, type Yaku } from "./yaku.js";

const pon = (tile: Tile): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from: 1 });
const chi = (called: Tile, ...consumed: Tile[]): Meld => ({ type: "chi", called, consumed, from: 3 });
const openKan = (tile: Tile): Meld => ({ type: "openKan", called: tile, consumed: [tile, tile, tile], from: 1 });
const closedKan = (tile: Tile): Meld => ({ type: "closedKan", consumed: [tile, tile, tile, tile] });

// The last tile written is the winning tile. You are North, in the South round.
function makeWin(how: "ron" | "tsumo", handText: string, melds: Meld[]): Win {
  const hand = parseHand(handText);
  return { hand, melds, seatWind: "N", roundWind: "S", winningTile: hand.at(-1)!, tsumo: how === "tsumo" };
}

const asObject = (yaku: Yaku[]) => Object.fromEntries(yaku.map(({ name, han }) => [name, han]));

// The yaku from the sets, for a hand that can only be read one way.
function fromSets(how: "ron" | "tsumo", handText: string, ...melds: Meld[]): Record<string, number> {
  const win = makeWin(how, handText, melds);
  const splits = splitHand(win.hand, melds.length);
  expect(splits).toHaveLength(1);
  return asObject(setYaku(win, splits[0]!));
}

const fromTiles = (how: "ron" | "tsumo", handText: string, ...melds: Meld[]) => asObject(tileYaku(makeWin(how, handText, melds)));

const readings = (handText: string, ...melds: Meld[]) => winReadings(makeWin("ron", handText, melds));

describe("pinfu", () => {
  it("is 1 han for four runs won on a two-sided wait, by ron or tsumo", () => {
    expect(fromSets("ron", "567m 456p 789s EE 234s")).toEqual({ pinfu: 1 });
    expect(fromSets("tsumo", "567m 456p 789s EE 234s")).toEqual({ pinfu: 1 });
  });

  it("can be won on either end of the run", () => {
    expect(fromSets("ron", "567m 456p 789s EE 342s")).toEqual({ pinfu: 1 });
  });

  it("can be won on a 1 or a 9, if the other end was open too", () => {
    expect(fromSets("ron", "567m 456p 345m EE 231s")).toEqual({ pinfu: 1 });
    expect(fromSets("ron", "567m 456p 345m EE 789s")).toEqual({ pinfu: 1 });
  });

  it("works when the winning tile is a red five", () => {
    expect(fromSets("ron", "567m 456p 789s EE 340s")).toEqual({ pinfu: 1 });
  });

  it("isn't there for a wait in the middle, at the edge, or on the pair", () => {
    expect(fromSets("ron", "567m 456p 789s EE 243s")).toEqual({});
    expect(fromSets("ron", "567m 456p 345m EE 123s")).toEqual({});
    expect(fromSets("ron", "567m 456p 345m EE 897s")).toEqual({});
    expect(fromSets("ron", "567m 456p 789s 234s EE")).toEqual({});
  });

  it("is there if any run that could have been finished had a two-sided wait", () => {
    // 3m finishes 123m from 12m (one side) or 345m from 45m (two sides).
    expect(fromSets("ron", "567p 456s EE 123m 453m")).toEqual({ pinfu: 1 });
  });

  it("isn't there with a pair of dragons, your wind or the round's wind", () => {
    expect(fromSets("ron", "567m 456p 789s CC 234s")).toEqual({});
    expect(fromSets("ron", "567m 456p 789s NN 234s")).toEqual({});
    expect(fromSets("ron", "567m 456p 789s SS 234s")).toEqual({});
  });

  it("isn't there with a triplet, a closed kan, or in an open hand", () => {
    expect(fromSets("ron", "567m 999p 789s EE 234s")).toEqual({});
    expect(fromSets("ron", "567m 456p EE 234s", closedKan("9p"))).toEqual({});
    expect(fromSets("ron", "567m 456p EE 234s", chi("7s", "8s", "9s"))).toEqual({});
  });
});

describe("sanankou", () => {
  it("is 2 han for three concealed triplets, open or closed", () => {
    expect(fromSets("ron", "234m 222p 555s 999m EE")).toEqual({ sanankou: 2 });
    expect(fromSets("ron", "222p 555s 999m EE", chi("3s", "1s", "2s"))).toEqual({ sanankou: 2 });
  });

  it("counts a triplet finished by tsumo, but not by ron", () => {
    expect(fromSets("tsumo", "234m 222p 555s EE 999m")).toEqual({ sanankou: 2 });
    expect(fromSets("ron", "234m 222p 555s EE 999m")).toEqual({});
  });

  it("knows that a red five finishes a triplet of fives", () => {
    expect(fromSets("ron", "234m 222p 999s EE 550m")).toEqual({});
  });

  it("counts closed kans, but not pons or open kans", () => {
    expect(fromSets("ron", "234m 222p 555s EE", closedKan("9m"))).toEqual({ sanankou: 2 });
    expect(fromSets("ron", "234m 222p 555s EE", pon("9m"))).toEqual({});
    expect(fromSets("ron", "234m 222p 555s EE", openKan("9m"))).toEqual({});
  });

  it("counts the triplet if the ron tile is in a run as well", () => {
    // You had 67m and 888m, and won on the fourth 8m.
    expect(fromSets("ron", "222p 555s EE 67m 8888m")).toEqual({ sanankou: 2 });
  });

  it("comes with toitoi if a ron finishes the fourth triplet", () => {
    expect(fromSets("ron", "222p 555s 999m EE 777m")).toEqual({ sanankou: 2, toitoi: 2 });
  });
});

describe("tsumo", () => {
  it("is 1 han for a closed hand that wins by tsumo", () => {
    expect(fromTiles("tsumo", "123m 456p 789s 234s EE")).toEqual({ tsumo: 1 });
    expect(fromTiles("tsumo", "123m 456p 789s EE", closedKan("9m"))).toEqual({ tsumo: 1 });
  });

  it("isn't there for a ron, or in an open hand", () => {
    expect(fromTiles("ron", "123m 456p 789s 234s EE")).toEqual({});
    expect(fromTiles("tsumo", "123m 456p 789s EE", pon("9m"))).toEqual({});
  });
});

describe("winReadings", () => {
  it("puts the yaku from the tiles and from the sets together", () => {
    const all = readings("678m 456p 345m 88s 234s");
    expect(all).toHaveLength(1);
    expect(asObject(all[0]!.yaku)).toEqual({ tanyao: 1, pinfu: 1 });
  });

  it("keeps the split with each reading", () => {
    const all = readings("456p EE 111222333m");
    expect(all.map((reading) => reading.split)).toEqual(splitHand(parseHand("456p EE 111222333m")));
  });

  it("counts the melds as well", () => {
    const all = readings("456p 88s", pon("C"), pon("7m"), closedKan("2s"));
    expect(all).toHaveLength(1);
    expect(asObject(all[0]!.yaku)).toEqual({ chun: 1 });
  });

  it("gives a reading without yaku for a hand that has none", () => {
    const all = readings("456p 789s 234m EE", pon("9m"));
    expect(all).toHaveLength(1);
    expect(all[0]!.yaku).toEqual([]);
  });

  it("gives chiitoitsu for seven pairs, with no split", () => {
    const all = readings("1133m 5577p 99s EENN");
    expect(all).toEqual([expect.objectContaining({ split: null, yaku: [{ name: "chiitoitsu", han: 2 }] })]);
  });

  it("lets chiitoitsu come together with yaku from the tiles", () => {
    const all = readings("11335577m EENNCC");
    expect(all).toHaveLength(1);
    expect(asObject(all[0]!.yaku)).toEqual({ chiitoitsu: 2, honitsu: 3 });
  });

  it("gives both readings for seven pairs that are also four runs", () => {
    const all = readings("223344m 667788p EE").map((reading) => asObject(reading.yaku));
    expect(all).toHaveLength(2);
    expect(all).toContainEqual({ ryanpeikou: 3 });
    expect(all).toContainEqual({ chiitoitsu: 2 });
  });
});
