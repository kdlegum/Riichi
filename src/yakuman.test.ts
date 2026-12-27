// Spec for src/yakuman.ts. Your job: make these pass, one group at a
// time.
//
// A YAKUMAN is a hand so rare that it's worth a fixed, huge score. We write one as
// 13 han, and a double one as 26. (Mahjong Soul's rules have four double ones.)
//
//   From the tiles:
//     tsuuiisou      13    only honours (seven pairs of them is daishichisei instead)
//     chinroutou     13    only terminals
//     ryuuiisou      13    only green tiles: 2s 3s 4s 6s 8s and F. You don't need F.
//
//   From the sets:
//     daisangen      13    triplets of all three dragons
//     shousuushii    13    triplets of three winds and a pair of the fourth
//     daisuushii     26    triplets of all four winds
//     suukantsu      13    four kans, of any kind
//
//   Closed hands only:
//     suuankou       13    four concealed triplets (closed kans count, and a triplet
//                          finished by a ron doesn't, just like in sanankou)
//     suuankouTanki  26    the same, if you were waiting on the pair
//     kokushi        13    thirteen orphans
//     kokushi13      26    the same, if you already had all thirteen, so any of them won
//     chuuren        13    1112345678999 in one suit, plus one more tile of that suit.
//                          No melds at all, not even a closed kan.
//     junseiChuuren  26    the same, if you already had exactly 1112345678999, so any tile of
//                          the suit won
//
// In src/yakuman.ts:
//
//   yakumanOf(win: Win, split: HandSplit | null): Yaku[]
//       Every yakuman the hand has when read this way, in any order. `split` is
//       null for seven pairs and thirteen orphans.
//
//   winReadings (in src/yaku.ts) changes in two ways:
//     - If a reading has a yakuman, its `yaku` are ONLY the yakuman. Everything
//       else is left out, however many normal yaku there are.
//     - Thirteen orphans is a reading too, with split: null.
//
// (Tenhou and chiihou, winning on your very first draw, come with round.ts.)
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { splitHand } from "./split.js";
import type { Tile } from "./tiles.js";
import { winReadings, type Win, type Yaku } from "./yaku.js";
import { yakumanOf } from "./yakuman.js";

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

// The yakuman, for a hand with at most one split.
function yakuman(how: "ron" | "tsumo", handText: string, ...melds: Meld[]): Record<string, number> {
  const win = makeWin(how, handText, melds);
  const splits = splitHand(win.hand, melds.length);
  expect(splits.length).toBeLessThanOrEqual(1);
  return asObject(yakumanOf(win, splits[0] ?? null));
}

const readings = (how: "ron" | "tsumo", handText: string, ...melds: Meld[]) =>
  winReadings(makeWin(how, handText, melds)).map((reading) => asObject(reading.yaku));

describe("yakuman from the tiles", () => {
  it("tsuuiisou: only honours", () => {
    expect(yakuman("ron", "EEE CC", pon("S"), pon("P"), pon("N"))).toEqual({ tsuuiisou: 13 });
    expect(yakuman("ron", "EE SS WW NN PP FF CC")).toEqual({ daishichisei: 26 }); // see custom-yaku.test.ts
    expect(yakuman("ron", "EEE CC", pon("S"), pon("P"), pon("1m"))).toEqual({});
  });

  it("chinroutou: only terminals", () => {
    expect(yakuman("ron", "111m 99p", pon("9m"), pon("1s"), pon("9s"))).toEqual({ chinroutou: 13 });
    expect(yakuman("ron", "111m EE", pon("9m"), pon("1s"), pon("9s"))).toEqual({});
    expect(yakuman("ron", "123m 99p", pon("9m"), pon("1s"), pon("9s"))).toEqual({});
  });

  it("ryuuiisou: only green tiles, with or without F", () => {
    expect(yakuman("ron", "234s 234s 666s FF", pon("8s"))).toEqual({ ryuuiisou: 13 });
    expect(yakuman("ron", "234s 234s 666s 88s", pon("F"))).toEqual({ ryuuiisou: 13 });
    expect(yakuman("ron", "22s 33s 44s 666s 88s", pon("8p"))).toEqual({});
    expect(yakuman("ron", "234s 234s 666s 88s", chi("3s", "2s", "4s"))).toEqual({ ryuuiisou: 13 });
    expect(yakuman("ron", "234s 234s 678s FF", pon("8s"))).toEqual({});
  });
});

describe("yakuman from the sets", () => {
  it("daisangen: triplets of all three dragons", () => {
    expect(yakuman("ron", "234m PPP 55p", pon("F"), pon("C"))).toEqual({ daisangen: 13 });
    expect(yakuman("ron", "234m 678p PPP CC", pon("F"))).toEqual({});
  });

  it("shousuushii: triplets of three winds and a pair of the fourth", () => {
    expect(yakuman("ron", "234m EEE NN", pon("S"), pon("W"))).toEqual({ shousuushii: 13 });
    expect(yakuman("ron", "234m EEE CC", pon("S"), pon("W"))).toEqual({});
  });

  it("daisuushii: triplets of all four winds, which is a double", () => {
    expect(yakuman("ron", "EEE 55p", pon("S"), pon("W"), pon("N"))).toEqual({ daisuushii: 26 });
  });

  it("suukantsu: four kans of any kind", () => {
    expect(yakuman("ron", "55p", openKan("2m"), closedKan("4s"), openKan("E"), openKan("9p"))).toEqual({ suukantsu: 13 });
    expect(yakuman("ron", "55p", openKan("2m"), closedKan("4s"), openKan("E"), pon("9p"))).toEqual({});
  });

  it("gives every yakuman in the hand", () => {
    expect(yakuman("ron", "PPP EE", pon("F"), pon("C"), pon("N"))).toEqual({ daisangen: 13, tsuuiisou: 13 });
  });
});

describe("suuankou", () => {
  it("is 13 if a tsumo finishes a triplet", () => {
    expect(yakuman("tsumo", "222p 555s 999m EE 777m")).toEqual({ suuankou: 13 });
  });

  it("isn't there if a ron finishes a triplet", () => {
    expect(yakuman("ron", "222p 555s 999m EE 777m")).toEqual({});
  });

  it("is 26 if you were waiting on the pair, by ron or tsumo", () => {
    expect(yakuman("ron", "222p 555s 999m 777m EE")).toEqual({ suuankouTanki: 26 });
    expect(yakuman("tsumo", "222p 555s 999m 777m EE")).toEqual({ suuankouTanki: 26 });
  });

  it("knows a wait on a pair of fives when it wins on the red one", () => {
    expect(yakuman("ron", "222p 555s 999m 777m 50p")).toEqual({ suuankouTanki: 26 });
  });

  it("counts closed kans, but not pons", () => {
    expect(yakuman("tsumo", "222p 555s EE 777m", closedKan("9m"))).toEqual({ suuankou: 13 });
    expect(yakuman("tsumo", "222p 555s EE 777m", pon("9m"))).toEqual({});
  });
});

describe("kokushi", () => {
  it("is 13 if you were waiting for the one that was missing", () => {
    expect(yakuman("ron", "119m 19p 19s ESWNPF C")).toEqual({ kokushi: 13 });
  });

  it("is 26 if you already had all thirteen", () => {
    expect(yakuman("ron", "19m 19p 19s ESWNPFC C")).toEqual({ kokushi13: 26 });
    expect(yakuman("tsumo", "19m 19p 19s ESWNPFC 1m")).toEqual({ kokushi13: 26 });
  });
});

describe("chuuren", () => {
  it("is 13 for 1112345678999 and one more", () => {
    expect(yakuman("ron", "1112355678999m 4m")).toEqual({ chuuren: 13 });
  });

  it("is 26 if you already had exactly 1112345678999", () => {
    expect(yakuman("ron", "1112345678999p 5p")).toEqual({ junseiChuuren: 26 });
    expect(yakuman("ron", "1112345678999p 1p")).toEqual({ junseiChuuren: 26 });
    expect(yakuman("ron", "1112346789995p 0p")).toEqual({ junseiChuuren: 26 });
  });

  it("isn't there for any other hand in one suit", () => {
    expect(yakuman("ron", "1112223456799s 9s")).toEqual({});
    expect(yakuman("ron", "11123456789m EE 9m")).toEqual({});
  });

  it("isn't there with a closed kan", () => {
    expect(yakuman("ron", "2345678999m 5m", closedKan("1m"))).toEqual({});
  });
});

describe("winReadings with yakuman", () => {
  it("leaves out all the normal yaku", () => {
    // Without the yakuman this would be toitoi, honitsu, haku, hatsu, chun and more.
    expect(readings("tsumo", "PPP FFF CCC 111m 99m")).toEqual([{ daisangen: 13, suuankouTanki: 26 }]);
  });

  it("gives a reading for thirteen orphans, with no split", () => {
    const all = winReadings(makeWin("ron", "19m 19p 19s ESWNPFC C", []));
    expect(all).toEqual([expect.objectContaining({ split: null, yaku: [{ name: "kokushi13", han: 26 }] })]);
  });

  it("finds tsuuiisou in seven pairs", () => {
    expect(readings("ron", "EE SS WW NN PP FF CC")).toEqual([{ tsuuiisou: 13 }]);
  });

  it("only changes the readings that have a yakuman", () => {
    // Three triplets and the pair wait make suuankou, but 123m three times doesn't.
    const all = readings("ron", "111222333m EEE 55p");
    expect(all).toHaveLength(2);
    expect(all).toContainEqual({ suuankouTanki: 26 });
    expect(all).toContainEqual({ iipeikou: 1 });
  });

  it("changes nothing for a hand without a yakuman", () => {
    expect(readings("ron", "678m 456p 345m 88s 234s")).toEqual([{ tanyao: 1, pinfu: 1 }]);
  });
});
