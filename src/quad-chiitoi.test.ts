// Spec for seven pairs with four of a kind (quadChiitoi). Your job: make these pass.
//
// With quadChiitoi on, four of the same tile count as two pairs. isSevenPairs can already
// do that. What's missing is telling it which rule this table plays, everywhere it matters:
//
//   isWinningHand(hand, meldCount = 0, quadChiitoiAllowed = false)
//   waits(hand, meldCount = 0, quadChiitoiAllowed = false)
//   winReadings(win, rules = STANDARD_RULES, table = STANDARD_TABLE)
//
// and in the round: ron, tsumo, furiten, riichi, and the closed kans you may make in riichi.
import { describe, expect, it } from "vitest";
import { parseHand } from "./hand.js";
import { bestScore } from "./points.js";
import { applyAction, isFuriten, legalActions, startRound, type Action, type RoundState } from "./round.js";
import { STANDARD_RULES, STANDARD_TABLE, type TableRules, type YakuRules } from "./rules.js";
import type { Tile } from "./tiles.js";
import { waits } from "./win.js";
import { winReadings, type Win } from "./yaku.js";

const QUADS: TableRules = { ...STANDARD_TABLE, quadChiitoi: true };
const READY = "1111m 3377m 88s PP N"; // waits for the N, if quads are allowed
const QUIET = "2299p 2299s SWEPF"; // does nothing with the tiles thrown here
const discard = (tile: Tile): Action => ({ type: "discard", tile });

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/** Plays these actions one after the other. */
function play(state: RoundState, ...actions: Action[]): RoundState {
  return deepFreeze(actions.reduce(applyAction, state));
}

/** East has to discard or can win. It's nobody's first turn. */
function eastHolding(hand: string, west: string, table: TableRules, changes: Partial<RoundState> = {}): RoundState {
  return deepFreeze({
    ...startRound(2026, STANDARD_RULES, table),
    hands: [hand, QUIET, west, QUIET].map(parseHand),
    discards: [["9m"], ["9m"], ["9m"], ["9m"]] as Tile[][],
    phase: "discard" as const,
    ...changes,
  });
}

const types = (state: RoundState) => legalActions(state).map((action) => action.type);

describe("waits", () => {
  it("only counts quads if you say so", () => {
    expect(waits(parseHand(READY))).toEqual([]);
    expect(waits(parseHand(READY), 0, true)).toEqual(["N"]);
  });

  it("can be the fourth copy of a tile", () => {
    expect(waits(parseHand("111m 3377m 5577p 88s"))).toEqual([]);
    expect(waits(parseHand("111m 3377m 5577p 88s"), 0, true)).toEqual(["1m"]);
  });
});

describe("the score", () => {
  const makeWin = (handText: string): Win => {
    const hand = parseHand(handText);
    return { hand, melds: [], seatWind: "N", roundWind: "S", winningTile: hand.at(-1)!, tsumo: false };
  };

  it("is that of a normal chiitoitsu", () => {
    const win = makeWin("1111m 3377m 88s PP NN");
    expect(bestScore(win)).toBeNull();
    expect(bestScore(win, STANDARD_RULES, QUADS)).toMatchObject({ han: 2, fu: 25, base: 400 });
  });

  it("is tsuuiisou for all honours, but never 大七星, which needs all seven of them", () => {
    const rules: YakuRules = { ...STANDARD_RULES, daishichisei: { on: true, closed: 26, open: 0 } };
    const readings = winReadings(makeWin("EEEE SS WW NN PP CC"), rules, QUADS);
    expect(readings.map((reading) => reading.yaku)).toEqual([[{ name: "tsuuiisou", han: 13 }]]);
  });
});

describe("winning in the round", () => {
  const EAST = "234m 456p 789s EEE C N";

  it("can be a ron", () => {
    expect(play(eastHolding(EAST, READY, STANDARD_TABLE), discard("N")).phase).not.toBe("ron");
    const state = play(eastHolding(EAST, READY, QUADS), discard("N"));
    expect(state.phase).toBe("ron");
    expect(play(state, { type: "ron" }).result).toMatchObject({ winners: [2], scores: [{ han: 2, fu: 25 }] });
  });

  it("can be a tsumo", () => {
    expect(types(eastHolding(READY + "N", QUIET, STANDARD_TABLE))).not.toContain("tsumo");
    const state = eastHolding(READY + "N", QUIET, QUADS);
    expect(types(state)).toContain("tsumo");
    expect(play(state, { type: "tsumo" }).result).toMatchObject({ winner: 0, score: { han: 3, fu: 25 } });
  });
});

describe("furiten", () => {
  it("counts the waits you have thrown yourself", () => {
    const discards: Tile[][] = [["9m"], ["9m"], ["N"], ["9m"]];
    expect(isFuriten(eastHolding(QUIET, READY, QUADS, { discards }), 2)).toBe(true);
    expect(isFuriten(eastHolding(QUIET, READY, STANDARD_TABLE, { discards }), 2)).toBe(false);
  });

  it("counts a wait that goes by without a yaku", () => {
    const rules: YakuRules = { ...STANDARD_RULES, chiitoitsu: { on: false, closed: 2, open: 0 } };
    const state = play(eastHolding("234m 456p 789s EEE C N", READY, QUADS, { rules }), discard("N"));
    expect(state.passedRon).toEqual([false, false, true, false]);
  });
});

describe("riichi", () => {
  it("is allowed if you're waiting with a quad", () => {
    expect(types(eastHolding(READY + "S", QUIET, STANDARD_TABLE))).not.toContain("riichi");
    const riichis = legalActions(eastHolding(READY + "S", QUIET, QUADS)).filter((action) => action.type === "riichi");
    expect(riichis).toEqual([{ type: "riichi", tile: "N" }, { type: "riichi", tile: "S" }]);
  });

  it("doesn't let you break up the hand with a closed kan", () => {
    // East waited for the last 1m, and has just drawn it.
    const state = eastHolding("111m 3377m 5577p 88s 1m", QUIET, QUADS, { riichi: [true, false, false, false] });
    expect(types(state)).toEqual(["tsumo", "discard"]);
  });

  it("is respected when it's open: nobody else can throw the N", () => {
    const west = [false, false, true, false];
    const rules: YakuRules = { ...STANDARD_RULES, openRiichi: { on: true, closed: 1, open: 0 } };
    const state = eastHolding("234m 456p 789s EEE C N", READY, QUADS, { rules, riichi: west, openRiichi: west });
    expect(legalActions(state)).toContainEqual(discard("C"));
    expect(legalActions(state)).not.toContainEqual(discard("N"));
  });
});
