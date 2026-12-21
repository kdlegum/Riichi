// Spec for src/round.ts. Your job: make these pass.
//
// A ROUND is everything on the table at one moment. It's just data:
//
//   RoundState = {
//     hands:    Tile[][]   4 hands, seat 0 is East (the dealer)
//     discards: Tile[][]   4 discard ponds, oldest tile first
//     liveWall: Tile[]     tiles left to draw; the next one is liveWall[0]
//     deadWall: Tile[]     untouched in this step
//     turn:     number     whose turn it is, 0 to 3
//     phase:    "draw" | "discard" | "over"     what has to happen next
//     result:   null while playing, then one of
//                 { type: "tsumo", winner: number }
//                 { type: "exhaustiveDraw" }      the wall ran out
//   }
//
// An ACTION is one move, also just data:
//
//   Action = { type: "draw" }
//          | { type: "discard", tile: Tile }
//          | { type: "tsumo" }
//
// That | makes a "discriminated union": check action.type and TypeScript
// knows which fields exist. After `case "discard":` you can use action.tile.
//
// The heart of the engine is one function:
//
//   applyAction(state, action) -> the NEXT state
//
// It never changes the state you give it; it builds a new one. This pattern
// is called a REDUCER. The UI, the bots, the server and replays will all go
// through this one function later.
//
// How the phases move:
//
//   "draw"    --draw-->     "discard"   same player, now holding 14 tiles
//   "discard" --discard-->  "draw"      next player (or "over" if no tiles left)
//   "discard" --tsumo-->    "over"
//
// Not in this step: ron, riichi, calls, kans, scoring. They come later.
//
// Suggested order: the types, startRound, applyAction for draw, then discard,
// then tsumo, then legalActions.
import { describe, expect, it } from "vitest";
import { deal } from "./deal.js";
import { parseHand } from "./hand.js";
import { applyAction, legalActions, startRound, type Action, type RoundState } from "./round.js";
import type { Tile } from "./tiles.js";
import { buildWall } from "./wall.js";

const SEED = 2026;

// Locks an object and everything inside it, so that any attempt to change it
// throws "Cannot assign to read only property" or "object is not extensible".
// If you see one of those errors, applyAction is changing the old state.
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/** A frozen round where it's East's turn to discard, holding exactly this hand. */
function eastHolding(hand: string, changes: Partial<RoundState> = {}): RoundState {
  const start = startRound(SEED);
  return deepFreeze({
    ...start,
    hands: [parseHand(hand), ...start.hands.slice(1)],
    phase: "discard" as const,
    ...changes,
  });
}

const WINNING = "123m 456p 789s EEE 55s";
const NOT_WINNING = "123m 456p 789s EEE 5s N";

describe("startRound", () => {
  it("deals the wall for that seed", () => {
    const state = startRound(SEED);
    const { hands, liveWall, deadWall } = deal(buildWall(SEED));
    expect(state.hands).toEqual(hands);
    expect(state.liveWall).toEqual(liveWall);
    expect(state.deadWall).toEqual(deadWall);
  });

  it("starts with East to draw, empty discards and no result", () => {
    const state = startRound(SEED);
    expect(state.turn).toBe(0);
    expect(state.phase).toBe("draw");
    expect(state.discards).toEqual([[], [], [], []]);
    expect(state.result).toBeNull();
  });

  it("gives each player their own discard pond", () => {
    // Watch out: new Array(4).fill([]) puts the SAME array in all four places.
    const { discards } = startRound(SEED);
    expect(new Set(discards).size).toBe(4);
  });
});

describe("applyAction: draw", () => {
  const before = deepFreeze(startRound(SEED));

  it("moves the first tile of the live wall to the end of the player's hand", () => {
    const after = applyAction(before, { type: "draw" });
    expect(after.hands[0]).toEqual([...before.hands[0]!, before.liveWall[0]]);
    expect(after.liveWall).toEqual(before.liveWall.slice(1));
  });

  it("keeps the turn and moves on to the discard phase", () => {
    const after = applyAction(before, { type: "draw" });
    expect(after.turn).toBe(0);
    expect(after.phase).toBe("discard");
  });

  it("leaves the other hands alone", () => {
    const after = applyAction(before, { type: "draw" });
    expect(after.hands.slice(1)).toEqual(before.hands.slice(1));
  });
});

describe("applyAction: discard", () => {
  it("moves the tile from the hand to that player's discards", () => {
    const after = applyAction(eastHolding(NOT_WINNING), { type: "discard", tile: "N" });
    expect(after.hands[0]).toEqual(parseHand("123m 456p 789s EEE 5s"));
    expect(after.discards).toEqual([["N"], [], [], []]);
  });

  it("removes only one copy", () => {
    const after = applyAction(eastHolding(NOT_WINNING), { type: "discard", tile: "E" });
    expect(after.hands[0]).toEqual(parseHand("123m 456p 789s EE 5s N"));
  });

  it("knows a red five from a plain five", () => {
    const state = eastHolding("50s 123m 456p 789s EEE");
    const after = applyAction(state, { type: "discard", tile: "5sr" });
    expect(after.hands[0]).toEqual(parseHand("5s 123m 456p 789s EEE"));
    expect(after.discards[0]).toEqual(["5sr"]);
  });

  it("adds new discards after the older ones", () => {
    const state = eastHolding(NOT_WINNING, { discards: [["9m", "C"], ["1p"], [], []] });
    const after = applyAction(state, { type: "discard", tile: "N" });
    expect(after.discards).toEqual([["9m", "C", "N"], ["1p"], [], []]);
  });

  it("passes the turn to the next player, who must draw", () => {
    const after = applyAction(eastHolding(NOT_WINNING), { type: "discard", tile: "N" });
    expect(after.turn).toBe(1);
    expect(after.phase).toBe("draw");
    expect(after.result).toBeNull();
  });

  it("goes back to East after North", () => {
    const start = startRound(SEED);
    const north = parseHand(NOT_WINNING);
    const state: RoundState = deepFreeze({
      ...start,
      hands: [...start.hands.slice(0, 3), north],
      turn: 3,
      phase: "discard",
    });
    const after = applyAction(state, { type: "discard", tile: "N" });
    expect(after.turn).toBe(0);
    expect(after.discards).toEqual([[], [], [], ["N"]]);
  });

  it("ends the round when the wall is empty", () => {
    const state = eastHolding(NOT_WINNING, { liveWall: [] });
    const after = applyAction(state, { type: "discard", tile: "N" });
    expect(after.phase).toBe("over");
    expect(after.result).toEqual({ type: "exhaustiveDraw" });
    expect(after.discards[0]).toEqual(["N"]);
  });
});

describe("applyAction: tsumo", () => {
  it("ends the round with the current player as the winner", () => {
    const after = applyAction(eastHolding(WINNING), { type: "tsumo" });
    expect(after.phase).toBe("over");
    expect(after.result).toEqual({ type: "tsumo", winner: 0 });
  });
});

describe("applyAction: illegal moves throw an error", () => {
  const over = eastHolding(WINNING, { phase: "over", result: { type: "tsumo", winner: 0 } });
  const cases: [string, RoundState, Action][] = [
    ["discarding before drawing", startRound(SEED), { type: "discard", tile: startRound(SEED).hands[0]![0]! }],
    ["drawing twice", eastHolding(NOT_WINNING), { type: "draw" }],
    ["discarding a tile you don't have", eastHolding(NOT_WINNING), { type: "discard", tile: "C" }],
    ["discarding a red five when you only have a plain one", eastHolding(NOT_WINNING), { type: "discard", tile: "5sr" }],
    ["tsumo without a winning hand", eastHolding(NOT_WINNING), { type: "tsumo" }],
    ["tsumo before drawing", startRound(SEED), { type: "tsumo" }],
    ["drawing after the round is over", over, { type: "draw" }],
    ["discarding after the round is over", over, { type: "discard", tile: "E" }],
    ["tsumo after the round is over", over, { type: "tsumo" }],
  ];

  it.each(cases)("%s", (_name, state, action) => {
    expect(() => applyAction(state, action)).toThrow();
  });
});

describe("legalActions", () => {
  // The order of the list doesn't matter, so these compare without it.
  const sameActions = (actual: Action[], expected: Action[]) => {
    expect(actual).toHaveLength(expected.length);
    expect(actual).toEqual(expect.arrayContaining(expected));
  };
  const discards = (tiles: Tile[]): Action[] => tiles.map((tile) => ({ type: "discard", tile }));

  it("is just draw at the start of a turn", () => {
    expect(legalActions(startRound(SEED))).toEqual([{ type: "draw" }]);
  });

  it("is one discard per different tile after drawing", () => {
    const state = eastHolding("11123m 50s 456p EE NN");
    sameActions(legalActions(state), discards(["1m", "2m", "3m", "5s", "5sr", "4p", "5p", "6p", "E", "N"]));
  });

  it("includes tsumo when the hand is complete", () => {
    const expected = discards(["1m", "2m", "3m", "4p", "5p", "6p", "7s", "8s", "9s", "E", "5s"]);
    sameActions(legalActions(eastHolding(WINNING)), [...expected, { type: "tsumo" }]);
  });

  it("is empty once the round is over", () => {
    const state = eastHolding(WINNING, { phase: "over", result: { type: "tsumo", winner: 0 } });
    expect(legalActions(state)).toEqual([]);
  });
});
