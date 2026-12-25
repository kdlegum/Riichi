// Spec for src/yaku.ts. Your job: make these pass, one group at a time.
//
// A YAKU is a pattern that a winning hand can have. You need at least one to
// win, and each is worth some HAN: the more han, the more points. Some are worth
// 1 han less in an open hand (one with called sets, see isOpen in riichi.ts).
//
// These are the ones that only depend on WHICH tiles are in the hand, not on how
// it splits into sets:
//
//                 closed   open
//   tanyao           1       1    only 2 to 8: no terminals, no honours
//   honroutou        2       2    only terminals and honours, with some of both
//   honitsu          3       2    one suit plus honours, with some of both
//   chinitsu         6       5    one suit and nothing else
//
// New file, src/yaku.ts:
//
//   type YakuName = "tanyao" | "honroutou" | "honitsu" | "chinitsu"
//   type Yaku = { name: YakuName; han: number }
//
//   type Win = {
//     hand: Tile[];     the tiles in the hand, with the winning tile
//     melds: Meld[];    called sets and closed kans, which are NOT in `hand`
//   }
//   (both of these will grow in the next pieces: see yaku-sets.test.ts)
//
//   tileYaku(win: Win): Yaku[]
//       Every yaku from the table that the hand has, in any order. You may take
//       it for granted that the hand is complete.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import type { Tile } from "./tiles.js";
import { tileYaku } from "./yaku.js";

const h = parseHand;

const pon = (tile: Tile): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from: 1 });
const chi = (called: Tile, ...consumed: Tile[]): Meld => ({ type: "chi", called, consumed, from: 3 });
const closedKan = (tile: Tile): Meld => ({ type: "closedKan", consumed: [tile, tile, tile, tile] });

// The yaku as { name: han }, so that the order doesn't matter.
function yaku(hand: string, ...melds: Meld[]): Record<string, number> {
  return Object.fromEntries(tileYaku({ hand: h(hand), melds, seatWind: "E", roundWind: "E", winningTile: h(hand).at(-1)!, tsumo: false }).map(({ name, han }) => [name, han]));
}

describe("tanyao", () => {
  it("is 1 han for a hand with only 2 to 8", () => {
    expect(yaku("234m 456p 678s 333s 55p")).toEqual({ tanyao: 1 });
  });

  it("is still 1 han in an open hand", () => {
    expect(yaku("234m 456p 678s 55p", pon("3s"))).toEqual({ tanyao: 1 });
  });

  it("allows red fives", () => {
    expect(yaku("340m 406p 678s 333s 55p")).toEqual({ tanyao: 1 });
  });

  it("works for seven pairs", () => {
    expect(yaku("2244m 5577p 3388s 66s")).toEqual({ tanyao: 1 });
  });

  it("isn't there with a terminal or an honour in the hand", () => {
    expect(yaku("123m 456p 678s 333s 55p")).toEqual({});
    expect(yaku("234m 456p 678s 333s EE")).toEqual({});
  });

  it("isn't there with a terminal or an honour in a meld", () => {
    expect(yaku("234m 456p 678s 55p", chi("9s", "7s", "8s"))).toEqual({});
    expect(yaku("234m 456p 678s 55p", closedKan("C"))).toEqual({});
  });
});

describe("honroutou", () => {
  it("is 2 han for terminals and honours only, open or closed", () => {
    expect(yaku("111m 999p 111s EEE CC")).toEqual({ honroutou: 2 });
    expect(yaku("111m 999p EEE CC", pon("1s"))).toEqual({ honroutou: 2 });
  });

  it("works for seven pairs", () => {
    expect(yaku("1199m 1199p 11s EE CC")).toEqual({ honroutou: 2 });
  });

  it("isn't there with a 2 to 8 in a meld", () => {
    expect(yaku("111m 999p EEE CC", pon("2s"))).toEqual({});
  });

  it("needs both terminals and honours", () => {
    expect(yaku("111m 999m 111p 999p 11s")).toEqual({});
    expect(yaku("EEE SSS WWW PPP CC")).toEqual({});
  });
});

describe("honitsu", () => {
  it("is 3 han for one suit plus honours", () => {
    expect(yaku("123m 456m 789m EEE CC")).toEqual({ honitsu: 3 });
  });

  it("is 2 han in an open hand", () => {
    expect(yaku("123p 456p EEE CC", pon("9p"))).toEqual({ honitsu: 2 });
  });

  it("is still 3 han with a closed kan, which doesn't open the hand", () => {
    expect(yaku("123s 456s EEE CC", closedKan("9s"))).toEqual({ honitsu: 3 });
  });

  it("counts honours that are only in a meld", () => {
    expect(yaku("123p 456p 789p 22p", pon("E"))).toEqual({ honitsu: 2 });
  });

  it("isn't there with a second suit in a meld", () => {
    expect(yaku("123p 456p EEE CC", pon("9s"))).toEqual({});
  });

  it("can come together with honroutou", () => {
    expect(yaku("111m 999m EEE SSS CC")).toEqual({ honitsu: 3, honroutou: 2 });
  });
});

describe("chinitsu", () => {
  it("is 6 han for one suit and nothing else, instead of honitsu", () => {
    expect(yaku("123s 456s 789s 111s 99s")).toEqual({ chinitsu: 6 });
  });

  it("is 5 han in an open hand", () => {
    expect(yaku("123s 456s 789s 99s", pon("1s"))).toEqual({ chinitsu: 5 });
  });

  it("isn't there with a second suit in a meld", () => {
    expect(yaku("123s 456s 789s 99s", pon("1m"))).toEqual({});
  });

  it("can come together with tanyao", () => {
    expect(yaku("234m 345m 678m 666m 88m")).toEqual({ chinitsu: 6, tanyao: 1 });
  });
});
