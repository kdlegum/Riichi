// Spec for src/round.ts. Your job: make these pass.
//
// A ROUND is everything on the table at one moment. It's just data:
//
//   RoundState = {
//     hands:    Tile[][]   4 hands, seat 0 is East (the dealer)
//     melds:    Meld[][]   4 lists of called sets, oldest first
//     discards: Tile[][]   4 discard ponds, oldest tile first
//     liveWall: Tile[]     tiles left to draw; the next one is liveWall[0]
//     deadWall: Tile[]     14 tiles; the first 4 are replacements after a kan
//     turn:     number     whose turn it is, 0 to 3
//     callers:  number[]   seats still deciding whether to call, first
//                          in line first. Empty outside the "call" phase.
//     phase:    "draw" | "discard" | "call" | "discardAfterCall"
//               | "drawAfterKan" | "over"
//     result:   null while playing, then one of
//                 { type: "tsumo", winner: number }
//                 { type: "exhaustiveDraw" }      the wall ran out
//                 { type: "abortiveDraw", reason: "fourKans" }
//   }
//
// An ACTION is one move, also just data:
//
//   Action = { type: "draw" }
//          | { type: "discard", tile: Tile }
//          | { type: "tsumo" }
//          | { type: "pon", consumed: Tile[] }
//          | { type: "chi", consumed: Tile[] }
//          | { type: "pass" }                          no thanks
//          | { type: "closedKan", consumed: Tile[] }   NEW: four tiles
//          | { type: "openKan", consumed: Tile[] }     NEW: three tiles
//          | { type: "addedKan", tile: Tile }          NEW: goes on a pon
//
// applyAction(state, action) builds the NEXT state and never changes the one
// you give it.
//
// How the phases move:
//
//   "draw"             --draw-->      "discard"           same player
//   "discard"          --tsumo-->     "over"
//   "discard"          --discard-->   "call"              if somebody can call
//                                     "draw"              if not: next player
//                                     "over"              if the wall is empty
//   "call"             --pon/chi-->   "discardAfterCall"  turn jumps to the caller
//                      --pass-->      "call"              if someone else can still call
//                                     "draw"              if not: next player
//   "discardAfterCall" --discard-->   same three as "discard"
//
// And with kans:
//
//   "discard"          --closedKan-->  "drawAfterKan"     same player
//   "discard"          --addedKan-->   "drawAfterKan"     same player
//   "call"             --openKan-->    "drawAfterKan"     turn jumps to the caller
//   "drawAfterKan"     --draw-->       "discard"          same player
//
// During "call", `turn` is still the player who discarded, so the tile on
// offer is the last one in discards[turn]. The player who has to answer is
// callers[0].
//
// Who gets priority? Pon beats chi. So the seat that can pon is asked first,
// and the seat that can chi is only asked if the pon is declined. (Two seats
// can never both pon the same tile: that would take five copies.)
//
// "discardAfterCall" is its own phase because two rules differ from a normal
// discard: you can't tsumo (you didn't draw), and forbiddenDiscards applies.
//
// Why the extra draw? A kan uses four tiles for one set, so you'd be one tile
// short. The replacement comes from the DEAD WALL. That must always hold 14
// tiles, so the last tile of the live wall moves over to fill the gap:
//
//   the 1st kan of the round takes deadWall[0], the 2nd takes deadWall[1], ...
//   and liveWall.at(-1) goes into that same spot.
//
// Filling the same spot means nothing else in the dead wall ever moves, which
// will matter for the dora indicators in step 6.
//
// Not in this step: ron, riichi, dora, scoring. They come later.
import { describe, expect, it } from "vitest";
import { deal } from "./deal.js";
import { parseHand } from "./hand.js";
import type { Meld } from "./calls.js";
import { actingSeat, applyAction, legalActions, startRound, type Action, type RoundState } from "./round.js";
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

// 13 tiles that can only pon 1m, 9m, 1p or 9p, and can't chi anything.
const QUIET = "1199m 1199p 19s SWP";

/** A frozen round where it's East's turn to discard, holding exactly this hand.
 *  Nobody else can call, unless East throws one of the tiles in QUIET. */
function eastHolding(hand: string, changes: Partial<RoundState> = {}): RoundState {
  return deepFreeze({
    ...startRound(SEED),
    hands: [hand, QUIET, QUIET, QUIET].map(parseHand),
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

  it("starts with no melds and nobody waiting to call", () => {
    const state = startRound(SEED);
    expect(state.melds).toEqual([[], [], [], []]);
    expect(state.callers).toEqual([]);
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
    const state: RoundState = deepFreeze({
      ...startRound(SEED),
      hands: [QUIET, QUIET, QUIET, NOT_WINNING].map(parseHand),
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

  it("counts melds as finished sets", () => {
    const melds: Meld[] = [
      { type: "pon", called: "E", consumed: ["E", "E"], from: 2 },
      { type: "chi", called: "4p", consumed: ["5p", "6p"], from: 3 },
    ];
    const after = applyAction(eastHolding("123m 789s 55s", { melds: [melds, [], [], []] }), { type: "tsumo" });
    expect(after.result).toEqual({ type: "tsumo", winner: 0 });
  });
});

// East has just thrown a tile. These build the other three hands so that we
// know exactly who can call it.
//
//   South (seat 1) sits right after East, so South is the only one who can chi.
const EAST = "123m 456p 789s EEE C";

/** East discards `tile` with these hands at South, West and North. */
function eastThrows(tile: Tile, south: string, west: string, north: string, changes: Partial<RoundState> = {}): RoundState {
  const before: RoundState = deepFreeze({
    ...startRound(SEED),
    hands: [[...parseHand(EAST), tile], ...[south, west, north].map(parseHand)],
    phase: "discard" as const,
    ...changes,
  });
  return deepFreeze(applyAction(before, { type: "discard", tile }));
}

const CAN_CHI = "56m 1199p 19s SSWPF"; // 56m wants a 4m or 7m
const CAN_PON = "44m 1199p 19s SSWPF"; // 44m wants a 4m
const CAN_BOTH = "4456m 1199p 19s SWP";

describe("after a discard: who gets asked", () => {
  it("skips the call phase when nobody can call", () => {
    const state = eastThrows("4m", QUIET, QUIET, QUIET);
    expect(state.phase).toBe("draw");
    expect(state.turn).toBe(1);
    expect(state.callers).toEqual([]);
  });

  it("asks a player who can pon, wherever they sit", () => {
    expect(eastThrows("4m", CAN_PON, QUIET, QUIET).callers).toEqual([1]);
    expect(eastThrows("4m", QUIET, CAN_PON, QUIET).callers).toEqual([2]);
    expect(eastThrows("4m", QUIET, QUIET, CAN_PON).callers).toEqual([3]);
  });

  it("asks only the next player about chi", () => {
    expect(eastThrows("4m", CAN_CHI, QUIET, QUIET).callers).toEqual([1]);
    expect(eastThrows("4m", QUIET, CAN_CHI, CAN_CHI).phase).toBe("draw");
  });

  it("goes round the table: East is next after North", () => {
    const before: RoundState = deepFreeze({
      ...startRound(SEED),
      hands: [parseHand(CAN_CHI), parseHand(QUIET), parseHand(QUIET), [...parseHand(EAST), "4m"]],
      turn: 3,
      phase: "discard",
    });
    const state = applyAction(before, { type: "discard", tile: "4m" });
    expect(state.phase).toBe("call");
    expect(state.callers).toEqual([0]);
  });

  it("asks pon before chi", () => {
    expect(eastThrows("4m", CAN_CHI, QUIET, CAN_PON).callers).toEqual([3, 1]);
  });

  it("asks a player who can do both only once", () => {
    expect(eastThrows("4m", CAN_BOTH, QUIET, QUIET).callers).toEqual([1]);
  });

  it("never offers a player their own discard", () => {
    // East holds EEE and throws one of them.
    const state = applyAction(eastHolding(NOT_WINNING), { type: "discard", tile: "E" });
    expect(state.phase).toBe("draw");
  });

  it("keeps the turn with the player who discarded, and the tile in their pond", () => {
    const state = eastThrows("4m", CAN_CHI, QUIET, CAN_PON);
    expect(state.phase).toBe("call");
    expect(state.turn).toBe(0);
    expect(state.discards[0]).toEqual(["4m"]);
  });

  it("does not offer the very last discard", () => {
    const state = eastThrows("4m", CAN_CHI, QUIET, CAN_PON, { liveWall: [] });
    expect(state.phase).toBe("over");
    expect(state.result).toEqual({ type: "exhaustiveDraw" });
    expect(state.callers).toEqual([]);
  });

  it("does not offer a chi that would leave you with nothing you may discard", () => {
    // After chi with 56m, South would hold only 4m 7m, and both are forbidden.
    const pon = (tile: Tile): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from: 3 });
    const melds = [[], [pon("S"), pon("W"), pon("N")], [], []];
    expect(eastThrows("4m", "4567m", QUIET, QUIET, { melds }).phase).toBe("draw");
    expect(eastThrows("4m", "4568m", QUIET, QUIET, { melds }).phase).toBe("call");
  });
});

describe("applyAction: pass", () => {
  it("asks the next caller in line", () => {
    const after = applyAction(eastThrows("4m", CAN_CHI, QUIET, CAN_PON), { type: "pass" });
    expect(after.phase).toBe("call");
    expect(after.callers).toEqual([1]);
    expect(after.turn).toBe(0);
  });

  it("moves on to the next player's draw when nobody is left to ask", () => {
    const before = eastThrows("4m", QUIET, QUIET, CAN_PON);
    const after = applyAction(before, { type: "pass" });
    expect(after.phase).toBe("draw");
    expect(after.callers).toEqual([]);
    expect(after.turn).toBe(1); // the player after East, not after the one who passed
    expect(after.discards[0]).toEqual(["4m"]);
    expect(after.hands).toEqual(before.hands);
  });
});

describe("applyAction: pon", () => {
  const before = () => eastThrows("4m", CAN_CHI, QUIET, CAN_PON);
  const after = () => applyAction(before(), { type: "pon", consumed: ["4m", "4m"] });

  it("makes a meld from two hand tiles and the discard", () => {
    expect(after().hands[3]).toEqual(parseHand("1199p 19s SSWPF"));
    expect(after().melds).toEqual([[], [], [], [{ type: "pon", called: "4m", consumed: ["4m", "4m"], from: 0 }]]);
  });

  it("takes the tile out of the pond, so every tile is in exactly one place", () => {
    expect(after().discards).toEqual([[], [], [], []]);
  });

  it("gives the caller the turn, to discard without drawing", () => {
    expect(after().turn).toBe(3);
    expect(after().phase).toBe("discardAfterCall");
    expect(after().liveWall).toEqual(before().liveWall);
  });

  it("clears the line, so nobody else is asked about that tile", () => {
    expect(after().callers).toEqual([]);
  });

  it("uses exactly the tiles you chose", () => {
    const state = eastThrows("5m", QUIET, "550m 1199p 19s SWPF", QUIET);
    const withRed = applyAction(state, { type: "pon", consumed: ["5m", "5mr"] });
    expect(withRed.hands[2]).toEqual(parseHand("5m 1199p 19s SWPF"));
    const withoutRed = applyAction(state, { type: "pon", consumed: ["5m", "5m"] });
    expect(withoutRed.hands[2]).toEqual(parseHand("0m 1199p 19s SWPF"));
  });
});

describe("applyAction: chi", () => {
  it("makes a meld and gives the caller the turn", () => {
    const after = applyAction(eastThrows("4m", CAN_CHI, QUIET, QUIET), { type: "chi", consumed: ["5m", "6m"] });
    expect(after.hands[1]).toEqual(parseHand("1199p 19s SSWPF"));
    expect(after.melds[1]).toEqual([{ type: "chi", called: "4m", consumed: ["5m", "6m"], from: 0 }]);
    expect(after.discards[0]).toEqual([]);
    expect(after.turn).toBe(1);
    expect(after.phase).toBe("discardAfterCall");
  });

  it("adds new melds after the older ones", () => {
    const old: Meld = { type: "pon", called: "N", consumed: ["N", "N"], from: 3 };
    const state = eastThrows("4m", "56m 119p 19s SWP", QUIET, QUIET, { melds: [[], [old], [], []] });
    const after = applyAction(state, { type: "chi", consumed: ["5m", "6m"] });
    expect(after.melds[1]).toEqual([old, { type: "chi", called: "4m", consumed: ["5m", "6m"], from: 0 }]);
  });
});

describe("applyAction: discard after a call", () => {
  // West pons East's 4m, so South loses a turn.
  const called = () => deepFreeze(applyAction(eastThrows("4m", QUIET, CAN_PON, QUIET), { type: "pon", consumed: ["4m", "4m"] }));

  it("moves on to the player after the caller", () => {
    const after = applyAction(called(), { type: "discard", tile: "F" });
    expect(after.phase).toBe("draw");
    expect(after.turn).toBe(3);
    expect(after.discards).toEqual([[], [], ["F"], []]);
  });

  it("can itself be called", () => {
    // North holds 23s, and West throws a 1s.
    const ponned = applyAction(eastThrows("4m", QUIET, CAN_PON, "23s 1199m 5577p SWP"), { type: "pon", consumed: ["4m", "4m"] });
    const after = applyAction(ponned, { type: "discard", tile: "1s" });
    expect(after.phase).toBe("call");
    expect(after.turn).toBe(2);
    expect(after.callers).toEqual([3]);
  });
});

describe("actingSeat", () => {
  // Who has to make the next decision? The UI and the bots will ask this a lot.
  it("is the player whose turn it is", () => {
    expect(actingSeat(startRound(SEED))).toBe(0);
    expect(actingSeat(eastHolding(NOT_WINNING, { turn: 2 }))).toBe(2);
  });

  it("is the first caller in line during the call phase", () => {
    expect(actingSeat(eastThrows("4m", CAN_CHI, QUIET, CAN_PON))).toBe(3);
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

describe("applyAction: illegal calls throw an error", () => {
  const chiOrPon = () => eastThrows("4m", CAN_CHI, QUIET, CAN_PON);
  const justCalled = () =>
    applyAction(eastThrows("4m", "4456m 789p 123s EEE", QUIET, QUIET), { type: "chi", consumed: ["5m", "6m"] });
  const completedByCall = () =>
    applyAction(eastThrows("4m", "56m 789p 123s EEE FF", QUIET, QUIET), { type: "chi", consumed: ["5m", "6m"] });

  // The table is built inside each test, so a half-finished applyAction only
  // breaks the tests that need it.
  const cases: [string, () => RoundState, Action][] = [
    ["passing when there is nothing to call", () => startRound(SEED), { type: "pass" }],
    ["passing instead of discarding", () => eastHolding(NOT_WINNING), { type: "pass" }],
    ["drawing while someone can still call", () => chiOrPon(), { type: "draw" }],
    ["discarding while someone can still call", () => chiOrPon(), { type: "discard", tile: "C" }],
    ["chi while someone else can still pon", () => chiOrPon(), { type: "chi", consumed: ["5m", "6m"] }],
    ["pon with tiles that don't match", () => chiOrPon(), { type: "pon", consumed: ["1p", "1p"] }],
    ["pon with a tile you don't have", () => chiOrPon(), { type: "pon", consumed: ["4m", "4p"] }],
    ["pon with only one tile", () => chiOrPon(), { type: "pon", consumed: ["4m"] }],
    ["pon when there is nothing to call", () => eastHolding(NOT_WINNING), { type: "pon", consumed: ["E", "E"] }],
    ["chi by a player who isn't next", () => eastThrows("4m", QUIET, CAN_BOTH, QUIET), { type: "chi", consumed: ["5m", "6m"] }],
    ["chi with tiles that don't make a run", () => applyAction(chiOrPon(), { type: "pass" }), { type: "chi", consumed: ["5m", "S"] }],
    ["drawing after a call", () => justCalled(), { type: "draw" }],
    ["discarding the tile you just called", () => justCalled(), { type: "discard", tile: "4m" }],
    ["tsumo right after a call, even with a complete hand", () => completedByCall(), { type: "tsumo" }],
  ];

  it.each(cases)("%s", (_name, makeState, action) => {
    const state = makeState();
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

  it("is each way to pon or kan, plus pass", () => {
    const state = eastThrows("5m", QUIET, "550m 1199p 19s SWPF", QUIET);
    sameActions(legalActions(state), [
      { type: "pon", consumed: ["5m", "5m"] },
      { type: "pon", consumed: ["5m", "5mr"] },
      { type: "openKan", consumed: ["5m", "5m", "5mr"] },
      { type: "pass" },
    ]);
  });

  it("is each way to chi, plus pass", () => {
    const state = eastThrows("4m", "2356m 1199p 19s SWP", QUIET, QUIET);
    sameActions(legalActions(state), [
      { type: "chi", consumed: ["2m", "3m"] },
      { type: "chi", consumed: ["3m", "5m"] },
      { type: "chi", consumed: ["5m", "6m"] },
      { type: "pass" },
    ]);
  });

  it("includes both pon and chi for a player who can do both", () => {
    sameActions(legalActions(eastThrows("4m", CAN_BOTH, QUIET, QUIET)), [
      { type: "pon", consumed: ["4m", "4m"] },
      { type: "chi", consumed: ["5m", "6m"] },
      { type: "pass" },
    ]);
  });

  it("does not offer chi to a player who isn't next", () => {
    sameActions(legalActions(eastThrows("4m", QUIET, CAN_BOTH, QUIET)), [
      { type: "pon", consumed: ["4m", "4m"] },
      { type: "pass" },
    ]);
  });

  it("leaves out forbidden discards after a call", () => {
    const state = eastThrows("4m", "44567m 1199p 19s SW", QUIET, QUIET);
    const after = applyAction(state, { type: "chi", consumed: ["5m", "6m"] });
    // 4m (the tile you called) and 7m (the other end) are out.
    sameActions(legalActions(after), discards(["1p", "9p", "1s", "9s", "S", "W"]));
  });

  it("does not offer tsumo right after a call, even with a complete hand", () => {
    const state = eastThrows("4m", "56m 789p 123s EEE FF", QUIET, QUIET);
    const after = applyAction(state, { type: "chi", consumed: ["5m", "6m"] });
    expect(legalActions(after)).not.toContainEqual({ type: "tsumo" });
  });

  it("is empty once the round is over", () => {
    const state = eastHolding(WINNING, { phase: "over", result: { type: "tsumo", winner: 0 } });
    expect(legalActions(state)).toEqual([]);
  });
});

// ---------------------------------------------------------------- kans ----

const kanOf = (tile: Tile): Meld => ({ type: "closedKan", consumed: [tile, tile, tile, tile] });
const ponOf = (tile: Tile): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from: 2 });
const DRAW: Action = { type: "draw" };

describe("closed kan", () => {
  const KAN_E: Action = { type: "closedKan", consumed: ["E", "E", "E", "E"] };
  const before = () => eastHolding("123m 456p 789s EEEE C");
  const after = () => deepFreeze(applyAction(before(), KAN_E));

  it("is offered when you hold all four", () => {
    expect(legalActions(before())).toContainEqual(KAN_E);
    expect(legalActions(eastHolding(WINNING)).map((action) => action.type)).not.toContain("closedKan");
  });

  it("moves the four tiles from the hand to a meld", () => {
    expect(after().hands[0]).toEqual(parseHand("123m 456p 789s C"));
    expect(after().melds).toEqual([[kanOf("E")], [], [], []]);
  });

  it("keeps the turn, and the only thing to do is draw", () => {
    expect(after().turn).toBe(0);
    expect(after().phase).toBe("drawAfterKan");
    expect(legalActions(after())).toEqual([DRAW]);
  });

  it("can use four tiles you were dealt, not just the one you drew", () => {
    const state = eastHolding("EEEE 123m 456p 789s C");
    expect(applyAction(state, KAN_E).hands[0]).toEqual(parseHand("123m 456p 789s C"));
  });
});

describe("drawing after a kan", () => {
  const kanned = () =>
    deepFreeze(applyAction(eastHolding("123m 456p 789s EEEE C"), { type: "closedKan", consumed: ["E", "E", "E", "E"] }));

  it("takes the first dead wall tile", () => {
    const before = kanned();
    const after = applyAction(before, DRAW);
    expect(after.hands[0]).toEqual([...before.hands[0]!, before.deadWall[0]]);
    expect(after.phase).toBe("discard");
    expect(after.turn).toBe(0);
  });

  it("fills the gap with the last live tile, so the dead wall stays at 14", () => {
    const before = kanned();
    const after = applyAction(before, DRAW);
    expect(after.deadWall).toEqual([before.liveWall.at(-1), ...before.deadWall.slice(1)]);
    expect(after.liveWall).toEqual(before.liveWall.slice(0, -1));
  });

  it("takes the next dead wall tile for each kan, whoever made the others", () => {
    const before: RoundState = deepFreeze({ ...kanned(), melds: [[kanOf("E")], [kanOf("N")], [ponOf("W")], []] });
    const after = applyAction(before, DRAW);
    expect(after.hands[0]!.at(-1)).toBe(before.deadWall[1]);
    expect(after.deadWall).toEqual(before.deadWall.with(1, before.liveWall.at(-1)!));
  });

  it("can win the round on the replacement tile", () => {
    const start = startRound(SEED);
    const state = eastHolding("123m 456p 789s EEEE C", { deadWall: ["C", ...start.deadWall.slice(1)] });
    const drawn = applyAction(applyAction(state, { type: "closedKan", consumed: ["E", "E", "E", "E"] }), DRAW);
    expect(legalActions(drawn)).toContainEqual({ type: "tsumo" });
    expect(applyAction(drawn, { type: "tsumo" }).result).toEqual({ type: "tsumo", winner: 0 });
  });

  it("can be followed by another kan", () => {
    const start = startRound(SEED);
    const state = eastHolding("123m 456p 999s EEEE C", { deadWall: ["9s", ...start.deadWall.slice(1)] });
    const drawn = applyAction(applyAction(state, { type: "closedKan", consumed: ["E", "E", "E", "E"] }), DRAW);
    expect(legalActions(drawn)).toContainEqual({ type: "closedKan", consumed: ["9s", "9s", "9s", "9s"] });
  });
});

describe("open kan", () => {
  const CAN_KAN = "444m 1199p 19s SWPF";
  const KAN_4M: Action = { type: "openKan", consumed: ["4m", "4m", "4m"] };
  const before = () => eastThrows("4m", CAN_CHI, QUIET, CAN_KAN);
  const after = () => applyAction(before(), KAN_4M);

  it("is offered next to pon when you hold three", () => {
    expect(before().callers).toEqual([3, 1]);
    expect(legalActions(before())).toContainEqual(KAN_4M);
    expect(legalActions(before())).toContainEqual({ type: "pon", consumed: ["4m", "4m"] });
  });

  it("is not offered when you only hold two", () => {
    const state = eastThrows("4m", QUIET, QUIET, CAN_PON);
    expect(legalActions(state).map((action) => action.type)).not.toContain("openKan");
  });

  it("makes a meld from three hand tiles and the discard", () => {
    expect(after().hands[3]).toEqual(parseHand("1199p 19s SWPF"));
    expect(after().melds[3]).toEqual([{ type: "openKan", called: "4m", consumed: ["4m", "4m", "4m"], from: 0 }]);
    expect(after().discards[0]).toEqual([]);
  });

  it("gives the caller the turn, to draw a replacement first", () => {
    expect(after().turn).toBe(3);
    expect(after().callers).toEqual([]);
    expect(after().phase).toBe("drawAfterKan");
  });
});

describe("added kan", () => {
  const ADD_E: Action = { type: "addedKan", tile: "E" };
  const before = () => eastHolding("123m 456p 789s E C", { melds: [[ponOf("E")], [], [], []] });

  it("is offered when you hold the fourth tile of your pon", () => {
    expect(legalActions(before())).toContainEqual(ADD_E);
  });

  it("is not offered for somebody else's pon", () => {
    const state = eastHolding("123m 456p 789s E CC 1s N", { melds: [[], [ponOf("E")], [], []] });
    expect(legalActions(state).map((action) => action.type)).not.toContain("addedKan");
  });

  it("turns the pon into a kan, remembering who it was called from", () => {
    const after = applyAction(before(), ADD_E);
    expect(after.hands[0]).toEqual(parseHand("123m 456p 789s C"));
    expect(after.melds[0]).toEqual([{ type: "addedKan", called: "E", consumed: ["E", "E", "E"], from: 2 }]);
    expect(after.phase).toBe("drawAfterKan");
    expect(after.turn).toBe(0);
  });

  it("keeps the melds in the same order", () => {
    const state = eastHolding("123m 456p E C", { melds: [[ponOf("E"), ponOf("N")], [], [], []] });
    const after = applyAction(state, ADD_E);
    expect(after.melds[0]!.map((meld) => meld.type)).toEqual(["addedKan", "pon"]);
  });

  it("puts the added tile last, even a red five", () => {
    const state = eastHolding("123m 456p 789s 0s C", { melds: [[ponOf("5s")], [], [], []] });
    const after = applyAction(state, { type: "addedKan", tile: "5sr" });
    expect(after.melds[0]).toEqual([{ type: "addedKan", called: "5s", consumed: ["5s", "5s", "5sr"], from: 2 }]);
  });
});

describe("when you can't kan", () => {
  const types = (state: RoundState) => legalActions(state).map((action) => action.type);
  // All by North, because the round would end if two players shared them.
  const fourKans = [[], [], [], [kanOf("1m"), kanOf("9m"), kanOf("N"), kanOf("P")]];

  it("not on the very last tile, because nothing is left to refill the dead wall", () => {
    expect(types(eastHolding("123m 456p 789s EEEE C", { liveWall: [] }))).not.toContain("closedKan");
    const withPon = eastHolding("123m 456p 789s E C", { melds: [[ponOf("E")], [], [], []], liveWall: [] });
    expect(types(withPon)).not.toContain("addedKan");
  });

  it("not a fifth kan in one round", () => {
    expect(types(eastHolding("123m 456p 789s EEEE C", { melds: fourKans }))).not.toContain("closedKan");
    const withPon = eastHolding("123m 456p 789s E C", { melds: [[ponOf("E")], ...fourKans.slice(1)] });
    expect(types(withPon)).not.toContain("addedKan");
    const threeOfThem = eastThrows("4m", "444m 1199p 19s SWPF", QUIET, QUIET, { melds: fourKans });
    expect(types(threeOfThem)).toContain("pon");
    expect(types(threeOfThem)).not.toContain("openKan");
  });

  it("not right after calling pon or chi", () => {
    const state = eastThrows("4m", "44m 1199p EEEE SWP", QUIET, QUIET);
    const after = applyAction(state, { type: "pon", consumed: ["4m", "4m"] });
    expect(types(after)).not.toContain("closedKan");
  });

  // The table is built inside each test, so a half-finished applyAction only
  // breaks the tests that need it.
  const cases: [string, () => RoundState, Action][] = [
    ["closed kan with only three", () => eastHolding(WINNING), { type: "closedKan", consumed: ["E", "E", "E"] }],
    ["closed kan with tiles you don't have", () => eastHolding(WINNING), { type: "closedKan", consumed: ["E", "E", "E", "E"] }],
    ["closed kan on the last tile", () => eastHolding("123m 456p 789s EEEE C", { liveWall: [] }), { type: "closedKan", consumed: ["E", "E", "E", "E"] }],
    ["added kan without a pon", () => eastHolding(NOT_WINNING), { type: "addedKan", tile: "N" }],
    ["open kan with only two", () => eastThrows("4m", QUIET, QUIET, CAN_PON), { type: "openKan", consumed: ["4m", "4m", "4m"] }],
    [
      "discarding before drawing the replacement",
      () => applyAction(eastHolding("123m 456p 789s EEEE C"), { type: "closedKan", consumed: ["E", "E", "E", "E"] }),
      { type: "discard", tile: "C" },
    ],
  ];

  it.each(cases)("throws: %s", (_name, makeState, action) => {
    const state = makeState();
    expect(() => applyAction(state, action)).toThrow();
  });
});

// Suukaikan: once two or more players have made four kans between them, the
// round is a draw. It ends on the discard after the fourth kan, so that player
// still gets their replacement tile and a chance to win with it. If all four
// belong to one player, play goes on, because they may be going for suukantsu.
describe("four kans", () => {
  // East holds EEEE and makes the fourth kan of the round.
  const eastKans = (melds: Meld[][]) =>
    deepFreeze(applyAction(eastHolding("123m 456p 789s EEEE C", { melds }), { type: "closedKan", consumed: ["E", "E", "E", "E"] }));
  const shared = [[], [kanOf("1m"), kanOf("9m")], [kanOf("N")], []];

  it("ends the round on the next discard when players share them", () => {
    const after = applyAction(applyAction(eastKans(shared), DRAW), { type: "discard", tile: "C" });
    expect(after.phase).toBe("over");
    expect(after.result).toEqual({ type: "abortiveDraw", reason: "fourKans" });
    expect(after.callers).toEqual([]);
    expect(after.discards[0]).toEqual(["C"]);
  });

  it("still lets the player draw, and win on the replacement tile", () => {
    const start = startRound(SEED);
    const state = { ...eastKans(shared), deadWall: start.deadWall.with(3, "C") };
    const drawn = applyAction(state, DRAW);
    expect(drawn.phase).toBe("discard");
    expect(applyAction(drawn, { type: "tsumo" }).result).toEqual({ type: "tsumo", winner: 0 });
  });

  it("goes on when one player made all four", () => {
    const state = eastHolding("9m C", { melds: [[kanOf("1m"), kanOf("1p"), kanOf("N"), kanOf("E")], [], [], []] });
    expect(applyAction(state, { type: "discard", tile: "C" }).phase).toBe("draw");
  });

  it("goes on after only three", () => {
    const three = eastKans([[], [kanOf("1m")], [kanOf("N")], []]);
    expect(applyAction(applyAction(three, DRAW), { type: "discard", tile: "C" }).phase).toBe("draw");
  });
});
