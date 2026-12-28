// Spec for ron and furiten, in src/round.ts. Your job: make these pass.
// (Do `waits` in src/win.ts first. Its tests are at the bottom of win.test.ts.)
//
// RON is winning on somebody else's discard. After each discard, everyone whose
// hand it completes gets asked, BEFORE anybody is asked about pon or chi.
//
// New in RoundState:
//
//   phase:     also "ron"    waiting for callers[0] to say ron or pass
//   winners:   number[]      seats that have said ron to this tile so far
//   passedRon: boolean[]     one per seat: did they pass on a ron since their
//                            own last discard? (for furiten)
//
// New Action:       { type: "ron" }
// New RoundResult:  { type: "ron", winners: number[], from: number, tile: Tile }
//
// How the phases move now:
//
//   "discard"  --discard-->    "ron"    if the tile completes somebody's hand
//                              if not: "call", "draw" or "declare", as before
//   "ron"      --ron/pass-->   "ron"    if someone else still has to answer
//                              "over"   if not, and at least one said ron
//                              if everyone passed: "call", "draw" or "declare",
//                              just as if the ron phase had never happened
//
// Two or three players can win on the same tile. That's why the round waits for
// everyone's answer. `callers` and `winners` go round the table, starting with
// the player after the one who discarded.
//
// The winning tile stays in the pond, so a ron winner's hand has 13 tiles.
//
// FURITEN means you may not ron (tsumo is still fine). You are furiten if:
//   1. any tile you're waiting for is one you have thrown yourself, even if
//      somebody called it, and even if it's a different one of your waits; or
//   2. you passed on a ron. This lasts until your own next discard.
//
// You also need a yaku to win: see yaku-to-win.test.ts. Most hands here have PPP for that.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { actingSeat, applyAction, isFuriten, legalActions, startRound, type Action, type RoundState } from "./round.js";
import type { Tile } from "./tiles.js";

const SEED = 2026;
const RON: Action = { type: "ron" };
const PASS: Action = { type: "pass" };
const DRAW: Action = { type: "draw" };

// Locks a state, so that any attempt to change it throws an error.
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

// East throws a 4m in nearly every test. These are the hands that see it:
const QUIET = "1199m 1199p 19s SWP"; //     does nothing with a 4m
const WAITS_14M = "23m 456p 789s PPP 55s"; // wins on 1m or 4m (and could chi)
const WAITS_4M = "4m 456p 789s PPP 234s"; //  wins on 4m only
const CAN_PON = "44m 1199p 19s SSWPF";

/** East discards `tile` with these hands at South, West and North. */
function eastThrows(tile: Tile, south: string, west: string, north: string, changes: Partial<RoundState> = {}): RoundState {
  const before: RoundState = deepFreeze({
    ...startRound(SEED),
    hands: [[...parseHand("123m 456p 789s EEE C"), tile], ...[south, west, north].map(parseHand)],
    phase: "discard" as const,
    ...changes,
  });
  return deepFreeze(applyAction(before, { type: "discard", tile }));
}

/** Plays these actions one after the other. */
function play(state: RoundState, ...actions: Action[]): RoundState {
  return deepFreeze(actions.reduce(applyAction, state));
}

describe("ron: starting a round", () => {
  it("has no winners, and nobody has passed on a ron", () => {
    const state = startRound(SEED);
    expect(state.winners).toEqual([]);
    expect(state.passedRon).toEqual([false, false, false, false]);
  });
});

describe("ron: who gets asked", () => {
  it("asks a player whose hand the discard completes, wherever they sit", () => {
    for (const seat of [1, 2, 3]) {
      const hands = [QUIET, QUIET, QUIET].with(seat - 1, WAITS_14M) as [string, string, string];
      const state = eastThrows("4m", ...hands);
      expect(state.phase).toBe("ron");
      expect(state.callers).toEqual([seat]);
      expect(actingSeat(state)).toBe(seat);
    }
  });

  it("offers exactly ron and pass", () => {
    const actions = legalActions(eastThrows("4m", WAITS_14M, QUIET, QUIET));
    expect(actions).toHaveLength(2);
    expect(actions).toEqual(expect.arrayContaining([RON, PASS]));
  });

  it("skips the ron phase when the tile completes nobody's hand", () => {
    expect(eastThrows("5m", QUIET, WAITS_14M, QUIET).phase).toBe("draw");
    expect(eastThrows("4m", CAN_PON, QUIET, QUIET).phase).toBe("call");
  });

  it("asks everyone who could win, going round from the next player", () => {
    expect(eastThrows("4m", WAITS_14M, QUIET, WAITS_4M).callers).toEqual([1, 3]);
    const westThrows: RoundState = {
      ...startRound(SEED),
      hands: [WAITS_14M, WAITS_4M, "123m 456p 789s EEE C 4m", QUIET].map(parseHand),
      turn: 2,
      phase: "discard",
    };
    expect(applyAction(westThrows, { type: "discard", tile: "4m" }).callers).toEqual([0, 1]);
  });

  it("asks about ron before pon, even if the pon player sits closer", () => {
    const state = eastThrows("4m", CAN_PON, QUIET, WAITS_14M);
    expect(state.phase).toBe("ron");
    expect(state.callers).toEqual([3]);
  });

  it("counts melds as finished sets", () => {
    const pon: Meld = { type: "pon", called: "P", consumed: ["P", "P"], from: 3 };
    const state = eastThrows("4m", QUIET, "23m 456p 789s 55s", QUIET, { melds: [[], [], [pon], []] });
    expect(state.phase).toBe("ron");
    expect(state.callers).toEqual([2]);
  });

  it("treats a red five as a plain five", () => {
    const state = eastThrows("5mr", QUIET, "34m 456p 789s PPP 55s", QUIET);
    expect(state.phase).toBe("ron");
  });

  it("works on a discard made right after a call", () => {
    // South pons East's 4m, then throws an F that West is waiting for.
    const called = play(eastThrows("4m", CAN_PON, "F 456p 789s PPP 234s", QUIET), { type: "pon", consumed: ["4m", "4m"] });
    const state = applyAction(called, { type: "discard", tile: "F" });
    expect(state.phase).toBe("ron");
    expect(state.callers).toEqual([2]);
  });

  it("works on the very last discard, even though pon and chi don't", () => {
    const state = eastThrows("4m", CAN_PON, WAITS_14M, QUIET, { liveWall: [] });
    expect(state.phase).toBe("ron");
    expect(state.callers).toEqual([2]);
  });
});

describe("ron: saying ron", () => {
  it("ends the round, and says who won, who threw the tile, and which tile", () => {
    const after = play(eastThrows("4m", QUIET, WAITS_14M, QUIET), RON);
    expect(after.phase).toBe("over");
    expect(after.result).toMatchObject({ type: "ron", winners: [2], from: 0, tile: "4m" });
    expect(after.callers).toEqual([]);
    expect(legalActions(after)).toEqual([]);
  });

  it("leaves the tile in the pond and the winner's hand at 13", () => {
    const after = play(eastThrows("4m", QUIET, WAITS_14M, QUIET), RON);
    expect(after.discards[0]).toEqual(["4m"]);
    expect(after.hands[2]).toEqual(parseHand(WAITS_14M));
  });

  it("waits for everyone else who could win before ending the round", () => {
    const after = play(eastThrows("4m", WAITS_14M, QUIET, WAITS_4M), RON);
    expect(after.phase).toBe("ron");
    expect(after.winners).toEqual([1]);
    expect(after.callers).toEqual([3]);
    expect(after.result).toBeNull();
  });

  it("can have two winners, or three", () => {
    const two = play(eastThrows("4m", WAITS_14M, QUIET, WAITS_4M), RON, RON);
    expect(two.result).toMatchObject({ type: "ron", winners: [1, 3], from: 0, tile: "4m" });
    const three = play(eastThrows("4m", WAITS_14M, WAITS_14M, WAITS_4M), RON, RON, RON);
    expect(three.result).toMatchObject({ type: "ron", winners: [1, 2, 3], from: 0, tile: "4m" });
  });
});

describe("ron: passing", () => {
  it("still lets the others win", () => {
    const start = eastThrows("4m", WAITS_14M, QUIET, WAITS_4M);
    expect(play(start, PASS, RON).result).toMatchObject({ type: "ron", winners: [3], from: 0, tile: "4m" });
    expect(play(start, RON, PASS).result).toMatchObject({ type: "ron", winners: [1], from: 0, tile: "4m" });
  });

  it("moves on to the next player's draw when nobody can call", () => {
    const after = play(eastThrows("4m", QUIET, WAITS_14M, QUIET), PASS);
    expect(after.phase).toBe("draw");
    expect(after.turn).toBe(1);
    expect(after.callers).toEqual([]);
  });

  it("then asks about pon and chi, as usual", () => {
    const after = play(eastThrows("4m", CAN_PON, QUIET, WAITS_14M), PASS);
    expect(after.phase).toBe("call");
    expect(after.turn).toBe(0);
    expect(after.callers).toEqual([1]);
  });

  it("lets you call the same tile you didn't want to win on", () => {
    const after = play(eastThrows("4m", WAITS_14M, QUIET, QUIET), PASS);
    expect(after.phase).toBe("call");
    expect(legalActions(after)).toContainEqual({ type: "chi", consumed: ["2m", "3m"] });
  });

  it("on the last discard, ends the round in a draw", () => {
    const after = play(eastThrows("4m", CAN_PON, WAITS_14M, QUIET, { liveWall: [] }), PASS);
    expect(after.phase).toBe("declare"); // see noten.test.ts
    expect(after.result).toBeNull();
  });
});

describe("ron: illegal moves throw an error", () => {
  const cases: [string, () => RoundState, Action][] = [
    ["ron at the start of a turn", () => startRound(SEED), RON],
    ["ron during the call phase", () => eastThrows("4m", CAN_PON, QUIET, QUIET), RON],
    ["ron on your own tile", () => ({ ...startRound(SEED), hands: ["123m 456p 789s EEE 55s", QUIET, QUIET, QUIET].map(parseHand), phase: "discard" }), RON],
    ["drawing while someone can still ron", () => eastThrows("4m", QUIET, WAITS_14M, QUIET), DRAW],
    ["pon while someone can still ron", () => eastThrows("4m", CAN_PON, QUIET, WAITS_14M), { type: "pon", consumed: ["4m", "4m"] }],
    ["ron after the round is over", () => play(eastThrows("4m", QUIET, WAITS_14M, QUIET), RON), RON],
  ];

  it.each(cases)("%s", (_name, makeState, action) => {
    const state = makeState();
    expect(() => applyAction(state, action)).toThrow();
  });
});

describe("furiten: tiles you threw yourself", () => {
  // West waits for 1m and 4m throughout.
  const westPond = (...tiles: Tile[]): Partial<RoundState> => ({ discards: [[], [], tiles, []] });

  it("is false when you have thrown none of your waits", () => {
    const state = eastThrows("4m", QUIET, WAITS_14M, QUIET, westPond("N", "9p"));
    expect(isFuriten(state, 2)).toBe(false);
    expect(state.phase).toBe("ron");
  });

  it("stops you winning on the tile you threw", () => {
    const state = eastThrows("4m", QUIET, WAITS_14M, QUIET, westPond("N", "4m"));
    expect(isFuriten(state, 2)).toBe(true);
    expect(state.phase).toBe("draw");
  });

  it("stops you winning on your other waits too", () => {
    const state = eastThrows("4m", QUIET, WAITS_14M, QUIET, westPond("1m"));
    expect(isFuriten(state, 2)).toBe(true);
    expect(state.phase).toBe("draw");
  });

  it("still counts a tile that somebody called", () => {
    // North took West's 1m, so it's in North's meld and not in West's pond.
    const chi: Meld = { type: "chi", called: "1m", consumed: ["2m", "3m"], from: 2 };
    const state = eastThrows("4m", QUIET, WAITS_14M, "1199p 19s SWPF", { melds: [[], [], [], [chi]] });
    expect(isFuriten(state, 2)).toBe(true);
    expect(state.phase).toBe("draw");
  });

  it("counts it whoever called it, even the player discarding now", () => {
    const chi: Meld = { type: "chi", called: "1m", consumed: ["2m", "3m"], from: 2 };
    const pon: Meld = { type: "pon", called: "1m", consumed: ["1m", "1m"], from: 2 };
    expect(eastThrows("4m", QUIET, WAITS_14M, QUIET, { melds: [[pon], [], [], []] }).phase).toBe("draw");
    expect(eastThrows("4m", "1199p 19s SWPF", WAITS_14M, QUIET, { melds: [[], [chi], [], []] }).phase).toBe("draw");
  });

  it("treats a called red five as a plain five", () => {
    const pon: Meld = { type: "pon", called: "5mr", consumed: ["5m", "5m"], from: 2 };
    const state = eastThrows("5m", QUIET, "34m 456p 789s PPP 55s", "1199p 19s SWPF", { melds: [[], [], [], [pon]] });
    expect(isFuriten(state, 2)).toBe(true);
  });

  it("does not count tiles that other people threw", () => {
    const chi: Meld = { type: "chi", called: "1m", consumed: ["2m", "3m"], from: 2 };
    const state = eastThrows("4m", QUIET, QUIET, "23m 456p PPP 55s", {
      discards: [["1m"], ["4m"], [], []],
      melds: [[], [], [], [chi]],
    });
    expect(isFuriten(state, 3)).toBe(false);
    expect(state.phase).toBe("ron");
  });

  it("treats a red five as a plain five", () => {
    const state = eastThrows("5m", QUIET, "34m 456p 789s PPP 55s", QUIET, westPond("5mr"));
    expect(isFuriten(state, 2)).toBe(true);
  });

  it("only stops the furiten player", () => {
    expect(eastThrows("4m", WAITS_4M, WAITS_14M, QUIET, westPond("1m")).callers).toEqual([1]);
  });

  it("never stops tsumo", () => {
    const state: RoundState = {
      ...startRound(SEED),
      hands: [`${WAITS_14M} 4m`, QUIET, QUIET, QUIET].map(parseHand),
      discards: [["1m"], [], [], []],
      phase: "discard",
    };
    expect(legalActions(state)).toContainEqual({ type: "tsumo" });
  });
});

describe("furiten: after passing on a ron", () => {
  // West passes on East's 4m. Then South draws a 4m, West an F, North a 4m.
  const liveWall: Tile[] = ["4m", "F", "4m", ...startRound(SEED).liveWall.slice(3)];
  const passed = () => play(eastThrows("4m", QUIET, WAITS_4M, QUIET, { liveWall }), PASS);
  const THROW_4M: Action = { type: "discard", tile: "4m" };

  it("remembers who passed", () => {
    expect(passed().passedRon).toEqual([false, false, true, false]);
    expect(isFuriten(passed(), 2)).toBe(true);
  });

  it("stops you winning on the next player's tile", () => {
    const state = play(passed(), DRAW, THROW_4M);
    expect(state.phase).toBe("draw");
    expect(state.turn).toBe(2);
  });

  it("is over once you have discarded", () => {
    const thrown = play(passed(), DRAW, THROW_4M, DRAW, { type: "discard", tile: "F" });
    expect(thrown.passedRon).toEqual([false, false, false, false]);
    const state = play(thrown, DRAW, THROW_4M);
    expect(state.phase).toBe("ron");
    expect(state.callers).toEqual([2]);
  });

  it("does not come from passing on a pon", () => {
    const state = play(eastThrows("4m", QUIET, CAN_PON, QUIET), PASS);
    expect(state.passedRon).toEqual([false, false, false, false]);
  });
});
