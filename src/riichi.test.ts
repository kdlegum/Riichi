// Spec for riichi. Your job: make these pass, one group at a time.
//
// RIICHI is a bet that you're about to win. You declare it as you discard, and
// from then on your hand is locked: you throw whatever you draw until someone
// wins or the wall runs out.
//
// You may declare riichi if:
//   - your hand is closed: no pon, chi, open kan or added kan (a closed kan is fine)
//   - the tile you throw leaves you tenpai
//   - you have at least one more draw coming: 4 or more tiles in the live wall
// Nothing else matters. You may riichi when furiten (you just can't ron), and
// even when every tile you're waiting for is already gone.
// (You also need 1000 points. There are no points until step 8.)
//
// Once you're in riichi:
//   - you may only discard the tile you just drew
//   - you can't pon, chi or open kan. You can still ron and tsumo.
//   - if you pass on a ron, you're furiten for the REST OF THE ROUND
//   - you may make a closed kan, but only with the tile you just drew, and only
//     if your waits stay exactly the same
//
// New file, src/riichi.ts, which knows nothing about turns:
//
//   riichiOptions(hand, melds)      14 tiles, or 3 fewer for each meld.
//                                   Which tiles could you throw to riichi?
//                                   Each different tile once, in any order.
//   riichiKanOptions(hand, melds)   The closed kans you may make while in
//                                   riichi. The tile you just drew is the last
//                                   one in the hand. Same format as closedKanOptions.
//
// In src/round.ts:
//
//   RoundState gets  riichi: boolean[]                one per seat
//   Action gets      { type: "riichi", tile: Tile }   declare and throw this
//                                                     tile, in one action
//
// Not in this step: ippatsu and double riichi (step 7), the 1000 points (step 8).
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand, sortHand } from "./hand.js";
import { riichiKanOptions, riichiOptions } from "./riichi.js";
import { applyAction, isFuriten, legalActions, startRound, type Action, type RoundState } from "./round.js";
import type { Tile } from "./tiles.js";

const SEED = 2026;
const DRAW: Action = { type: "draw" };
const PASS: Action = { type: "pass" };
const discard = (tile: Tile): Action => ({ type: "discard", tile });
const riichi = (tile: Tile): Action => ({ type: "riichi", tile });

const PON_W: Meld = { type: "pon", called: "W", consumed: ["W", "W"], from: 2 };
const KAN_W: Meld = { type: "closedKan", consumed: ["W", "W", "W", "W"] };

// Locks a state, so that any attempt to change it throws an error.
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

const QUIET = "1199m 1199p 19s SWP"; // can't do anything with the tiles used here
const READY = "123m 456p 789s EEE 5s N"; // throw the 5s or the N to be tenpai

/** East has drawn and has to discard, holding exactly this hand. */
function eastHolding(hand: string, changes: Partial<RoundState> = {}): RoundState {
  return deepFreeze({
    ...startRound(SEED),
    hands: [hand, QUIET, QUIET, QUIET].map(parseHand),
    phase: "discard" as const,
    ...changes,
  });
}

const EAST_IN_RIICHI = { riichi: [true, false, false, false] };

// ------------------------------------------------------- src/riichi.ts ----

describe("riichi options", () => {
  const options = (hand: string, melds: Meld[] = []) => sortHand(riichiOptions(parseHand(hand), melds));

  it("is every tile you can throw and be tenpai", () => {
    expect(options(READY)).toEqual(["5s", "N"]);
  });

  it("is empty when no discard makes you tenpai", () => {
    expect(options("1199m 1199p 19s SWPF")).toEqual([]);
  });

  it("works for seven pairs", () => {
    expect(options("1133m 5577p 99s EE NC")).toEqual(["N", "C"]);
  });

  it("lists a tile once, but a red five and a plain five separately", () => {
    // This hand has already won, so throwing any tile leaves it tenpai.
    const all = options("123m 456p 789s EEE 50s");
    expect(all).toHaveLength(12);
    expect(all).toEqual(expect.arrayContaining(["5s", "5sr", "E"]));
  });

  it("is empty when your hand is open", () => {
    expect(options("123m 456p 789s 5s N", [PON_W])).toEqual([]);
  });

  it("still works after a closed kan", () => {
    expect(options("123m 456p 789s 5s N", [KAN_W])).toEqual(["5s", "N"]);
  });

  it("counts a wait even when you hold all four copies yourself", () => {
    // Throwing the N leaves 1111m 234p 567s 789s, waiting for a fifth 1m.
    // You can never win, but you're still allowed to riichi.
    expect(options("1111m 234p 567s 789s N")).toEqual(["1m", "N"]);
  });
});

describe("riichi kan options", () => {
  const options = (hand: string, melds: Meld[] = []) => riichiKanOptions(parseHand(hand), melds);

  it("allows a kan with the tile you drew when your waits stay the same", () => {
    expect(options("23m 456p 789s EEE 55s E")).toEqual([["E", "E", "E", "E"]]);
  });

  it("works when you already have a closed kan", () => {
    expect(options("23m 456p EEE 55s E", [KAN_W])).toEqual([["E", "E", "E", "E"]]);
  });

  it("does not allow a kan that changes your waits", () => {
    // 3334m waits for 2m, 4m and 5m. With the 3s in a kan, only 4m is left.
    expect(options("3334m 456p 789s EEE 3m")).toEqual([]);
  });

  it("does not allow a kan without the tile you drew", () => {
    expect(options("111123m 456p 789s 5s N")).toEqual([]);
  });

  it("is empty when you drew something else", () => {
    expect(options("23m 456p 789s EEE 55s N")).toEqual([]);
  });
});

// -------------------------------------------------------- src/round.ts ----

describe("declaring riichi", () => {
  const riichiTiles = (state: RoundState) =>
    sortHand(legalActions(state).flatMap((action) => (action.type === "riichi" ? [action.tile] : [])));

  it("starts with nobody in riichi", () => {
    expect(startRound(SEED).riichi).toEqual([false, false, false, false]);
  });

  it("is offered for each tile that leaves you tenpai, next to the normal discards", () => {
    const state = eastHolding(READY);
    expect(riichiTiles(state)).toEqual(["5s", "N"]);
    expect(legalActions(state)).toContainEqual(discard("N"));
    expect(legalActions(state)).toContainEqual(discard("1m"));
  });

  it("puts you in riichi and throws the tile", () => {
    const after = play(eastHolding(READY), riichi("N"));
    expect(after.riichi).toEqual([true, false, false, false]);
    expect(after.discards[0]).toEqual(["N"]);
    expect(after.hands[0]).toEqual(parseHand("123m 456p 789s EEE 5s"));
    expect(after.phase).toBe("draw");
    expect(after.turn).toBe(1);
  });

  it("does not happen with a normal discard", () => {
    expect(play(eastHolding(READY), discard("N")).riichi).toEqual([false, false, false, false]);
  });

  it("lets others win on the tile you declared with", () => {
    const hands = [READY, QUIET, "123m 456p 789s SSS N", QUIET].map(parseHand);
    const after = play(eastHolding(READY, { hands }), riichi("N"));
    expect(after.phase).toBe("ron");
    expect(after.callers).toEqual([2]);
  });

  it("lets others call the tile you declared with", () => {
    const hands = [READY, QUIET, "1199m 1199p 19s NNP", QUIET].map(parseHand);
    const after = play(eastHolding(READY, { hands }), riichi("N"));
    expect(after.phase).toBe("call");
    expect(after.riichi[0]).toBe(true);
  });

  it("needs at least 4 tiles left in the live wall", () => {
    const { liveWall } = startRound(SEED);
    expect(riichiTiles(eastHolding(READY, { liveWall: liveWall.slice(0, 4) }))).toEqual(["5s", "N"]);
    expect(riichiTiles(eastHolding(READY, { liveWall: liveWall.slice(0, 3) }))).toEqual([]);
  });

  it("is allowed when furiten", () => {
    const state = eastHolding(READY, { discards: [["5s"], [], [], []] });
    const after = play(state, riichi("N"));
    expect(after.riichi[0]).toBe(true);
    expect(isFuriten(after, 0)).toBe(true);
  });

  it("clears an earlier passed ron, like any other discard", () => {
    const state = eastHolding(READY, { passedRon: [true, false, false, false] });
    expect(play(state, riichi("N")).passedRon).toEqual([false, false, false, false]);
  });

  const cases: [string, () => RoundState, Action][] = [
    ["with a tile that doesn't leave you tenpai", () => eastHolding(READY), riichi("1m")],
    ["with a tile you don't have", () => eastHolding(READY), riichi("C")],
    ["with an open hand", () => eastHolding("123m 456p 789s 5s N", { melds: [[PON_W], [], [], []] }), riichi("N")],
    ["with too few tiles left", () => eastHolding(READY, { liveWall: ["1m", "2m", "3m"] }), riichi("N")],
    ["before drawing", () => eastHolding(READY, { phase: "draw" }), riichi("N")],
    ["twice", () => eastHolding(READY, EAST_IN_RIICHI), riichi("N")],
  ];

  it.each(cases)("throws: %s", (_name, makeState, action) => {
    const state = makeState();
    expect(() => applyAction(state, action)).toThrow();
  });
});

describe("in riichi", () => {
  // East has thrown a tile, and South, West and North hold these hands.
  const eastThrows = (tile: Tile, [south, west, north]: [string, string, string], changes: Partial<RoundState>) => {
    const east = [...parseHand("123m 456p 789s EEE C"), tile];
    const hands = [east, parseHand(south), parseHand(west), parseHand(north)];
    return play(eastHolding(READY, { hands, ...changes }), discard(tile));
  };
  const SOUTH = { riichi: [false, true, false, false] };
  const WEST = { riichi: [false, false, true, false] };

  it("only lets you throw the tile you just drew", () => {
    const state = eastHolding("123m 456p 789s EEE 5s N", EAST_IN_RIICHI);
    expect(legalActions(state)).toEqual([discard("N")]);
    expect(() => applyAction(state, discard("1m"))).toThrow();
    expect(play(state, discard("N")).discards[0]).toEqual(["N"]);
  });

  it("still lets you tsumo", () => {
    const actions = legalActions(eastHolding("123m 456p 789s EEE 55s", EAST_IN_RIICHI));
    expect(actions).toHaveLength(2);
    expect(actions).toEqual(expect.arrayContaining([{ type: "tsumo" }, discard("5s")]));
  });

  it("still lets you ron", () => {
    const state = eastThrows("4m", ["23m 456p 789s SSS 55s", QUIET, QUIET], SOUTH);
    expect(state.phase).toBe("ron");
    expect(state.callers).toEqual([1]);
  });

  it("never asks you about pon, chi or open kan", () => {
    expect(eastThrows("S", ["23m 456p 789s SSS 55s", QUIET, QUIET], SOUTH).phase).toBe("draw");
    // Passing on a 4m ron would normally lead to an offer to chi it with 23m.
    const passed = play(eastThrows("4m", ["23m 456p 789s SSS 55s", QUIET, QUIET], SOUTH), PASS);
    expect(passed.phase).toBe("draw");
  });

  it("does not stop anyone else from calling", () => {
    const state = eastThrows("S", ["23m 456p 789s SSS 55s", QUIET, "1199m 1199p 19s SSP"], SOUTH);
    expect(state.phase).toBe("call");
    expect(state.callers).toEqual([3]);
  });

  it("makes you furiten for the rest of the round if you pass on a ron", () => {
    // West passes on East's 4m. Then South draws a 4m, West an F, North a 4m.
    const liveWall: Tile[] = ["4m", "F", "4m", ...startRound(SEED).liveWall.slice(3)];
    const start = eastThrows("4m", [QUIET, "4m 456p 789s SSS 234s", QUIET], { ...WEST, liveWall });
    const afterWest = play(start, PASS, DRAW, discard("4m"), DRAW, discard("F"));
    expect(isFuriten(afterWest, 2)).toBe(true);
    expect(play(afterWest, DRAW, discard("4m")).phase).not.toBe("ron");
  });
});

describe("closed kan while in riichi", () => {
  const KAN_E: Action = { type: "closedKan", consumed: ["E", "E", "E", "E"] };
  const canKan = () => eastHolding("23m 456p 789s EEE 55s E", EAST_IN_RIICHI);

  it("is offered when it keeps your waits the same", () => {
    const actions = legalActions(canKan());
    expect(actions).toHaveLength(2);
    expect(actions).toEqual(expect.arrayContaining([KAN_E, discard("E")]));
  });

  it("keeps you in riichi, throwing whatever you draw next", () => {
    const deadWall: Tile[] = ["N", ...startRound(SEED).deadWall.slice(1)];
    const after = play({ ...canKan(), deadWall }, KAN_E, DRAW);
    expect(after.riichi[0]).toBe(true);
    expect(legalActions(after)).toEqual([discard("N")]);
  });

  it("is not allowed when it changes your waits", () => {
    const state = eastHolding("3334m 456p 789s EEE 3m", EAST_IN_RIICHI);
    expect(legalActions(state)).toEqual([discard("3m")]);
    expect(() => applyAction(state, { type: "closedKan", consumed: ["3m", "3m", "3m", "3m"] })).toThrow();
  });

  it("follows the normal rules when you're not in riichi", () => {
    const state = eastHolding("3334m 456p 789s EEE 3m");
    expect(legalActions(state)).toContainEqual({ type: "closedKan", consumed: ["3m", "3m", "3m", "3m"] });
  });
});
