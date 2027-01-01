// Spec for tenpai. Your job: make these pass.
//
// You're tenpai if one more tile would complete your hand. But if your own hand and melds
// already use all four copies of every tile you're waiting for, you're NOT tenpai: that tile
// can't exist. If the tiles are gone because they're in the ponds or in other hands, you're
// still tenpai, even though you can't win.
//
//   isTenpai(hand, melds, quadChiitoiAllowed = false): boolean     13 tiles, in src/riichi.ts
//
// You need to be tenpai to declare riichi, so riichiOptions follows the same rule. `waits`
// stays as it is: it still lists every tile that fits the shape.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand, sortHand } from "./hand.js";
import { isTenpai, riichiOptions } from "./riichi.js";
import { applyAction, legalActions, startRound, type RoundState } from "./round.js";
import type { Tile } from "./tiles.js";

const pon = (tile: Tile): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from: 2 });
const closedKan = (tile: Tile): Meld => ({ type: "closedKan", consumed: [tile, tile, tile, tile] });
const tenpai = (hand: string, melds: Meld[] = [], quads = false) => isTenpai(parseHand(hand), melds, quads);

describe("isTenpai", () => {
  it("is true when one tile completes the hand", () => {
    expect(tenpai("123m 456p 789s EEE 5s")).toBe(true);
    expect(tenpai("1133m 5577p 99s EE N")).toBe(true);
    expect(tenpai("456p 789s EEE 5s", [pon("W")])).toBe(true);
  });

  it("is false when no tile does", () => {
    expect(tenpai("1199m 1199p 19s SWP")).toBe(false);
  });

  it("is false when you hold all four of your only wait", () => {
    expect(tenpai("1111m 234p 567s 789s")).toBe(false);
    expect(tenpai("5550m 123p 789s 234s")).toBe(false); // a red five is a five too
  });

  it("counts your melds as well", () => {
    expect(tenpai("123m 456p 789s W", [pon("W")])).toBe(false);
    expect(tenpai("46m 123p 789s 55p", [closedKan("5m")])).toBe(false);
  });

  it("is true if just one of your waits is still possible", () => {
    // 2345m waits for 2m and 5m. You have four 2m, but not four 5m.
    expect(tenpai("2345m 456p 789s", [pon("2m")])).toBe(true);
  });

  it("follows the rule for quads in seven pairs", () => {
    expect(tenpai("1111m 3377m 88s PP N")).toBe(false);
    expect(tenpai("1111m 3377m 88s PP N", [], true)).toBe(true);
  });
});

describe("riichi", () => {
  const eastHolding = (hand: string, changes: Partial<RoundState> = {}): RoundState => ({
    ...startRound(2026),
    hands: [hand, "1199m 1199p 19s SWP", "1199m 1199p 19s SWP", "1199m 1199p 19s SWP"].map(parseHand),
    phase: "discard",
    ...changes,
  });

  it("can't be declared if you hold all four of your only wait", () => {
    // Throwing the N would leave you waiting for a fifth 1m. Throwing a 1m waits for the N.
    expect(sortHand(riichiOptions(parseHand("1111m 234p 567s 789s N"), []))).toEqual(["1m"]);
    const state = eastHolding("1111m 234p 567s 789s N");
    expect(legalActions(state)).not.toContainEqual({ type: "riichi", tile: "N" });
    expect(() => applyAction(state, { type: "riichi", tile: "N" })).toThrow();
  });

  it("can be declared if your wait is gone because others threw it", () => {
    const state = eastHolding("123m 456p 789s EEE 5s N", { discards: [["9m"], ["5s"], ["5s"], ["5s"]] });
    expect(legalActions(state)).toContainEqual({ type: "riichi", tile: "N" });
  });
});
