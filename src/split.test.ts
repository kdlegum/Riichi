// Spec for src/split.ts. Your job: make these pass.
//
// isStandardWin says WHETHER a hand is four sets and a pair. To score a hand we
// also need to know HOW it splits, because the same tiles can sometimes be read
// in more than one way, and each way can be worth different points:
//
//   111222333m 456p EE    111m 222m 333m 456p EE    three triplets and a run
//                         123m 123m 123m 456p EE    four runs
//
// The player gets whichever reading scores the most, so we need all of them.
//
// New file, src/split.ts:
//
//   type HandSet = { type: "run" | "triplet"; tile: Tile }
//       `tile` is the lowest tile of the set: 456p is { type: "run", tile: "4p" }.
//
//   type HandSplit = { pair: Tile; sets: HandSet[] }
//
//   splitHand(hand, meldCount = 0): HandSplit[]
//       Every different way to read the hand as sets plus one pair.
//       No way at all gives [].
//
// - As in win.ts, called sets aren't part of `hand`, so with one meld the hand
//   is 11 tiles and each split has three sets.
// - A red five comes back as a plain five.
// - The splits, and the sets inside them, can be in any order. The same split
//   must not appear twice, even with its sets in another order.
// - Seven pairs and thirteen orphans aren't made of sets, so they give [].
import { describe, expect, it } from "vitest";
import { parseHand } from "./hand.js";
import { createRng } from "./rng.js";
import { splitHand } from "./split.js";
import { TILE_KINDS, type Tile } from "./tiles.js";
import { indexToTile, isStandardWin, tileToIndex } from "./win.js";

const h = parseHand;

// Writes each split as text, like "EE 111m 456p", so that tests are easy to
// read and the order doesn't matter.
function splits(hand: string, meldCount?: number): string[] {
  return splitHand(h(hand), meldCount).map(({ pair, sets }) => {
    const setTexts = sets.map(({ type, tile }) => {
      if (type === "triplet") return text([tile, tile, tile]);
      const first = tileToIndex(tile);
      return text([tile, indexToTile(first + 1), indexToTile(first + 2)]);
    });
    return [text([pair, pair]), ...setTexts.sort()].join(" ");
  }).sort();
}

// ["4p", "5p", "6p"] -> "456p"
function text(tiles: Tile[]): string {
  const suit = tiles[0]!.slice(1);
  return tiles.map((tile) => tile[0]).join("") + suit;
}

describe("splitHand", () => {
  describe("one way", () => {
    it("splits four runs and a pair", () => {
      expect(splits("123m 456p 789s 234m 55p")).toEqual(["55p 123m 234m 456p 789s"]);
    });

    it("splits four triplets and a pair", () => {
      expect(splits("111m 444p 999s EEE NN")).toEqual(["NN 111m 444p 999s EEE"]);
    });

    it("uses four of a kind as a triplet and part of a run", () => {
      expect(splits("111123m 456p 789s CC")).toEqual(["CC 111m 123m 456p 789s"]);
    });

    it("keeps both copies when a run appears twice", () => {
      expect(splits("112233m 445566p 77s")).toEqual(["77s 123m 123m 456p 456p"]);
    });

    it("gives red fives back as plain fives", () => {
      expect(splits("340m 055p 789s 123s EE")).toEqual(["EE 123s 345m 555p 789s"]);
      expect(splits("123m 456m 789s 123s 05p")).toEqual(["55p 123m 123s 456m 789s"]);
    });
  });

  describe("with melds", () => {
    it("splits a hand that is 3 tiles shorter for each meld", () => {
      expect(splits("123m 456p 789s EE", 1)).toEqual(["EE 123m 456p 789s"]);
      expect(splits("123m EE", 3)).toEqual(["EE 123m"]);
    });

    it("splits a lone pair, with four melds", () => {
      expect(splits("EE", 4)).toEqual(["EE"]);
    });
  });

  describe("more than one way", () => {
    it("finds three triplets and three runs in the same tiles", () => {
      expect(splits("111222333m 456p EE")).toEqual([
        "EE 111m 222m 333m 456p",
        "EE 123m 123m 123m 456p",
      ]);
    });

    it("finds every tile that could be the pair", () => {
      expect(splits("22234555m", 2)).toEqual(["22m 234m 555m", "55m 222m 345m"]);
    });

    it("finds a different pair and different sets at once", () => {
      expect(splits("11112222333344m")).toEqual([
        "11m 123m 123m 234m 234m",
        "44m 111m 123m 222m 333m",
        "44m 123m 123m 123m 123m",
      ]);
    });
  });

  describe("no way", () => {
    it("gives [] for a hand that isn't complete", () => {
      expect(splits("123m 456p 789s 235m 55p")).toEqual([]);
    });

    it("gives [] for seven pairs and thirteen orphans", () => {
      expect(splits("1133m 5577p 99s EENN")).toEqual([]);
      expect(splits("19m 19p 19s ESWNPFC C")).toEqual([]);
    });

    it("does not make runs out of honours, or across two suits", () => {
      expect(splits("ESW NN", 3)).toEqual([]);
      expect(splits("89m 1p NN", 3)).toEqual([]);
    });

    it("gives [] for the wrong number of tiles", () => {
      expect(splits("123m 456p 789s EE")).toEqual([]);
      expect(splits("123m EE", 1)).toEqual([]);
    });
  });

  it("does not change the hand it is given", () => {
    const hand = h("111222333m 406p EE");
    splitHand(hand);
    expect(hand).toEqual(h("111222333m 406p EE"));
  });

  it("agrees with isStandardWin on 2000 random one-suit hands", () => {
    const random = createRng(7);
    for (let i = 0; i < 2000; i++) {
      const pool = TILE_KINDS.slice(0, 9).flatMap((tile) => [tile, tile, tile, tile]);
      const hand: Tile[] = [];
      while (hand.length < 14) {
        hand.push(pool.splice(Math.floor(random() * pool.length), 1)[0]!);
      }
      expect(splitHand(hand).length > 0, hand.join(" ")).toBe(isStandardWin(hand));
    }
  });
});
