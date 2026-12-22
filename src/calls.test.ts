// Spec for src/calls.ts. Do this file first. Your job: make these pass.
//
// A CALL is taking the tile somebody just discarded to finish a set:
//
//   pon   three of the same tile. From any player.
//   chi   a run, like 456m. Only from the player just before you.
//
// (Kans get their own round of tests after this.)
//
// The finished set is a MELD. It lies face up on the table and never changes:
//
//   Meld = {
//     type:     "chi" | "pon"
//     called:   Tile      the discard you took
//     consumed: Tile[]    the two tiles from your own hand, in sortHand order
//     from:     number    the seat that discarded it
//   }
//
// "called" and "consumed" are separate because the difference matters later:
// for drawing the sideways tile, for fu, and for talking to Miai (its MJAI
// format also says "consumed").
//
// Three small functions, none of which know about turns or rounds:
//
//   ponOptions(hand, tile)    every pair from the hand that could pon this tile
//   chiOptions(hand, tile)    every pair from the hand that could chi this tile
//   forbiddenDiscards(meld)   what you may NOT discard right after this call
//
// There can be several options because of red fives: ponning a 5m while you
// hold 5m 5m 5mr means choosing whether to show the red one.
import { describe, expect, it } from "vitest";
import { chiOptions, forbiddenDiscards, ponOptions, type Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import type { Tile } from "./tiles.js";

/** Same items, in any order. */
function sameItems(actual: readonly (Tile | Tile[])[], expected: readonly (Tile | Tile[])[]) {
  expect(actual).toHaveLength(expected.length);
  expect(actual).toEqual(expect.arrayContaining([...expected]));
}

describe("ponOptions", () => {
  it("needs two of the same tile in your hand", () => {
    expect(ponOptions(parseHand("EE 123m"), "E")).toEqual([["E", "E"]]);
    expect(ponOptions(parseHand("E 123m"), "E")).toEqual([]);
    expect(ponOptions(parseHand("123m"), "E")).toEqual([]);
  });

  it("gives the same pair only once when you hold three", () => {
    expect(ponOptions(parseHand("EEE 123m"), "E")).toEqual([["E", "E"]]);
  });

  it("treats a red five as a five, whether it's in your hand or the discard", () => {
    expect(ponOptions(parseHand("50m 9s"), "5m")).toEqual([["5m", "5mr"]]);
    expect(ponOptions(parseHand("55m 9s"), "5mr")).toEqual([["5m", "5m"]]);
  });

  it("lets you choose whether to use the red five", () => {
    sameItems(ponOptions(parseHand("550m"), "5m"), [["5m", "5m"], ["5m", "5mr"]]);
  });

  it("does not mix up suits", () => {
    expect(ponOptions(parseHand("5m 55p 5s"), "5s")).toEqual([]);
  });
});

describe("chiOptions", () => {
  it("fits the tile at the low end, the middle or the high end of a run", () => {
    expect(chiOptions(parseHand("56m E"), "4m")).toEqual([["5m", "6m"]]);
    expect(chiOptions(parseHand("46m E"), "5m")).toEqual([["4m", "6m"]]);
    expect(chiOptions(parseHand("45m E"), "6m")).toEqual([["4m", "5m"]]);
  });

  it("finds all three ways when you have them", () => {
    sameItems(chiOptions(parseHand("2356p"), "4p"), [["2p", "3p"], ["3p", "5p"], ["5p", "6p"]]);
  });

  it("gives the same pair only once when you hold duplicates", () => {
    expect(chiOptions(parseHand("5566m E"), "4m")).toEqual([["5m", "6m"]]);
  });

  it("lets you choose between a plain and a red five", () => {
    sameItems(chiOptions(parseHand("506m E"), "4m"), [["5m", "6m"], ["5mr", "6m"]]);
  });

  it("can take a red five from the discards", () => {
    expect(chiOptions(parseHand("46m E"), "5mr")).toEqual([["4m", "6m"]]);
  });

  it("does not wrap from 9 back to 1", () => {
    expect(chiOptions(parseHand("89m 2m E"), "1m")).toEqual([]);
    expect(chiOptions(parseHand("12s 8s E"), "9s")).toEqual([]);
  });

  it("does not cross suits", () => {
    // In the 34 counts, 9m and 1p sit next to each other.
    expect(chiOptions(parseHand("89m E"), "1p")).toEqual([]);
    expect(chiOptions(parseHand("5m 6p E"), "4m")).toEqual([]);
  });

  it("never works with honours", () => {
    expect(chiOptions(parseHand("ESWNPFC"), "S")).toEqual([]);
    // 9s and E are neighbours in the 34 counts too.
    expect(chiOptions(parseHand("89s E"), "E")).toEqual([]);
  });
});

// Swapping one tile of a set for another ("kuikae") is not allowed in Mahjong
// Soul. Say you hold 56m and chi a 4m. You can't then throw a 4m, because
// you'd be back where you started. You can't throw a 7m either: 567m was
// already a run, so you'd only have swapped the 7 for the 4.
describe("forbiddenDiscards", () => {
  const chi = (called: Tile, consumed: Tile[]): Meld => ({ type: "chi", called, consumed, from: 0 });
  const pon = (called: Tile, consumed: Tile[]): Meld => ({ type: "pon", called, consumed, from: 0 });

  it("is the tile itself after a pon", () => {
    sameItems(forbiddenDiscards(pon("E", ["E", "E"])), ["E"]);
  });

  it("is the tile and the other end of the run after a chi", () => {
    sameItems(forbiddenDiscards(chi("4m", ["5m", "6m"])), ["4m", "7m"]);
    sameItems(forbiddenDiscards(chi("6p", ["4p", "5p"])), ["6p", "3p"]);
  });

  it("is only the tile itself when it went in the middle", () => {
    sameItems(forbiddenDiscards(chi("4s", ["3s", "5s"])), ["4s"]);
  });

  it("is only the tile itself when the run touches the edge", () => {
    sameItems(forbiddenDiscards(chi("7m", ["8m", "9m"])), ["7m"]);
    sameItems(forbiddenDiscards(chi("3m", ["1m", "2m"])), ["3m"]);
  });

  it("covers both the plain and the red five", () => {
    sameItems(forbiddenDiscards(pon("5m", ["5m", "5m"])), ["5m", "5mr"]);
    sameItems(forbiddenDiscards(chi("5sr", ["4s", "6s"])), ["5s", "5sr"]);
    sameItems(forbiddenDiscards(chi("2p", ["3p", "4p"])), ["2p", "5p", "5pr"]);
    sameItems(forbiddenDiscards(chi("8p", ["6p", "7p"])), ["8p", "5p", "5pr"]);
  });
});
