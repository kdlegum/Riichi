// Spec for dora and robbing a kan. Your job: make these pass, one group at a time.
//
// DORA are bonus tiles: each one in a winning hand is worth 1 han. Which tiles
// are dora is decided by INDICATORS, tiles in the dead wall turned face up. The
// dora is the NEXT tile after the indicator:
//
//   numbers   1 -> 2 -> ... -> 9 -> 1    in the same suit
//   winds     E -> S -> W -> N -> E
//   dragons   P -> F -> C -> P           (white, green, red)
//
// New file, src/dora.ts, which knows nothing about turns:
//
//   doraFromIndicator(indicator)     the tile that the indicator makes dora.
//                                    A five is always the plain one.
//   countDora(tiles, indicators)     how many dora these tiles have. If two
//                                    indicators show the same tile, each copy
//                                    counts twice. (The bonus for a red five
//                                    is separate, and comes in step 7.)
//
// Where the indicators are in the dead wall:
//
//   deadWall[0] to [3]     replacement tiles for kans (step 5)
//   deadWall[4] to [8]     dora indicators, first one first
//   deadWall[9] to [13]    ura dora indicators, which lie under them. Only a
//                          winner in riichi gets to use those.
//
// In src/round.ts:
//
//   RoundState gets  doraCount: number     how many indicators are face up. Starts at 1.
//   doraIndicators(state)                  the face-up indicators
//   uraIndicators(state)                   just as many, from underneath
//
// Every kan turns over one more. WHEN depends on the kind of kan:
//
//   closed kan             right away
//   open kan, added kan    when that player discards, before anyone can ron.
//                          If they make another kan first, the waiting one is
//                          turned over then.
//
// ROBBING A KAN (chankan): when someone adds a tile to their pon, anybody
// waiting for that tile may ron it, as if it had been discarded. Everything
// about ron still applies: several winners, furiten, and passing.
//
//   RoundState gets  chankanTile: Tile | null   the tile of a kan that can be robbed.
//                                           It stays set if somebody wins on it
//                                           (step 7 needs that), and is null
//                                           otherwise.
//
//   "discard"  --addedKan-->   "ron"            if the tile completes somebody's hand
//                              "drawAfterKan"   if not, as before
//   "ron"      --all pass-->   "drawAfterKan"   the kan goes ahead
//
// A closed kan can only be robbed by thirteen orphans.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { countDora, doraFromIndicator } from "./dora.js";
import { parseHand } from "./hand.js";
import { applyAction, doraIndicators, isFuriten, legalActions, startRound, uraIndicators, type Action, type RoundState } from "./round.js";
import type { Tile } from "./tiles.js";

const SEED = 2026;
const h = parseHand;
const DRAW: Action = { type: "draw" };
const PASS: Action = { type: "pass" };
const RON: Action = { type: "ron" };
const discard = (tile: Tile): Action => ({ type: "discard", tile });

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

// A dead wall where you can tell every tile apart.
//                        kan draws    dora indicators   ura indicators
const DEAD_WALL: Tile[] = h("CFPN" + "12345p" + "12345s");
const QUIET = "1199m 1199p 19s SWP"; // can't do anything with the tiles used here
const PON_E: Meld = { type: "pon", called: "E", consumed: ["E", "E"], from: 2 };
const KAN_E: Action = { type: "closedKan", consumed: ["E", "E", "E", "E"] };
const ADD_E: Action = { type: "addedKan", tile: "E" };

/** East has drawn and has to discard. The others hold these hands. */
function eastHolding(hand: string, changes: Partial<RoundState> = {}, others = [QUIET, QUIET, QUIET]): RoundState {
  return deepFreeze({
    ...startRound(SEED),
    hands: [hand, ...others].map(parseHand),
    deadWall: DEAD_WALL,
    phase: "discard" as const,
    ...changes,
  });
}

// -------------------------------------------------------- src/dora.ts ----

describe("dora from an indicator", () => {
  const cases: [Tile, Tile][] = [
    ["1m", "2m"],
    ["8p", "9p"],
    ["9s", "1s"],
    ["9m", "1m"],
    ["4p", "5p"],
    ["5sr", "6s"],
    ["E", "S"],
    ["S", "W"],
    ["W", "N"],
    ["N", "E"],
    ["P", "F"],
    ["F", "C"],
    ["C", "P"],
  ];

  it.each(cases)("%s makes %s dora", (indicator, dora) => {
    expect(doraFromIndicator(indicator)).toBe(dora);
  });
});

describe("counting dora", () => {
  it("counts every copy of the dora", () => {
    expect(countDora(h("22234m 55p"), ["1m"])).toBe(3);
  });

  it("is 0 when there are none", () => {
    expect(countDora(h("22234m 55p"), ["2p"])).toBe(0);
    expect(countDora(h("22234m 55p"), [])).toBe(0);
  });

  it("adds up several indicators", () => {
    expect(countDora(h("22234m 55p"), ["1m", "4p"])).toBe(5);
  });

  it("counts twice when two indicators are the same", () => {
    expect(countDora(h("22234m 55p"), ["1m", "1m"])).toBe(6);
  });

  it("counts a red five like any other five", () => {
    expect(countDora(h("50p"), ["4p"])).toBe(2);
  });
});

// ------------------------------------------------------- src/round.ts ----

describe("dora indicators", () => {
  it("shows one at the start of the round", () => {
    const state = startRound(SEED);
    expect(state.doraCount).toBe(1);
    expect(doraIndicators(state)).toEqual([state.deadWall[4]]);
    expect(uraIndicators(state)).toEqual([state.deadWall[9]]);
  });

  it("shows as many as doraCount says", () => {
    const state = eastHolding(QUIET + "C", { doraCount: 3 });
    expect(doraIndicators(state)).toEqual(["1p", "2p", "3p"]);
    expect(uraIndicators(state)).toEqual(["1s", "2s", "3s"]);
  });
});

describe("kan dora", () => {
  const withPon = () => eastHolding("123m 456p 789s E C", { melds: [[PON_E], [], [], []] });

  it("is turned over right away for a closed kan", () => {
    const after = play(eastHolding("123m 456p 789s EEEE C"), KAN_E);
    expect(after.doraCount).toBe(2);
    expect(doraIndicators(after)).toEqual(["1p", "2p"]);
  });

  it("waits for the discard after an added kan", () => {
    const drawn = play(withPon(), ADD_E, DRAW);
    expect(drawn.doraCount).toBe(1);
    expect(play(drawn, discard("C")).doraCount).toBe(2);
  });

  it("waits for the discard after an open kan", () => {
    // South kans East's 4m.
    const start = eastHolding("123m 456p 789s EEE 4m C", {}, ["444m 1199p 19s SWPF", QUIET, QUIET]);
    const drawn = play(start, discard("4m"), { type: "openKan", consumed: ["4m", "4m", "4m"] }, DRAW);
    expect(drawn.doraCount).toBe(1);
    expect(play(drawn, discard("F")).doraCount).toBe(2);
  });

  it("is already turned over when someone wins on that discard", () => {
    const start = eastHolding("123m 456p 789s E C", { melds: [[PON_E], [], [], []] }, [QUIET, "123m 456p 789s PPP C", QUIET]);
    const after = play(start, ADD_E, DRAW, discard("C"));
    expect(after.phase).toBe("ron");
    expect(after.doraCount).toBe(2);
  });

  it("is not turned over when you win on the replacement tile", () => {
    // The replacement is a C, which completes the hand.
    const won = play(withPon(), ADD_E, DRAW, { type: "tsumo" });
    expect(won.doraCount).toBe(1);
  });

  it("is turned over when you make another kan before discarding", () => {
    const pons = [PON_E, { ...PON_E, called: "N", consumed: ["N", "N"] } as Meld];
    const start = eastHolding("123m 456p E N", { melds: [pons, [], [], []] });
    const second = play(start, ADD_E, DRAW, { type: "addedKan", tile: "N" });
    expect(second.doraCount).toBe(2); // the first kan's. The second one still waits.
    expect(play(second, DRAW, discard("C")).doraCount).toBe(3);
  });

  it("turns over two at once for a closed kan after an added kan", () => {
    const start = eastHolding("123m 456p E NNNN", { melds: [[PON_E], [], [], []] });
    const after = play(start, ADD_E, DRAW, { type: "closedKan", consumed: ["N", "N", "N", "N"] });
    expect(after.doraCount).toBe(3);
  });

  it("does not change with normal discards", () => {
    expect(play(eastHolding("123m 456p 789s EEE NC"), discard("C")).doraCount).toBe(1);
  });
});

describe("robbing an added kan", () => {
  const WAITS_E = "123m 456p 789s PPP E"; // wins on an E
  const ORPHANS = "19m 19p 19s SWNPFC C"; // thirteen orphans, wins on an E
  const start = (others: string[], changes: Partial<RoundState> = {}) =>
    eastHolding("123m 456p 789s E C", { melds: [[{ ...PON_E, from: 3 } as Meld], [], [], []], ...changes }, others);

  it("asks everyone whose hand the tile completes", () => {
    const state = play(start([WAITS_E, ORPHANS, QUIET]), ADD_E);
    expect(state.phase).toBe("ron");
    expect(state.callers).toEqual([1, 2]);
    expect(state.chankanTile).toBe("E");
    expect(legalActions(state)).toEqual(expect.arrayContaining([RON, PASS]));
  });

  it("skips straight to the replacement tile when nobody can win", () => {
    const state = play(start([QUIET, QUIET, QUIET]), ADD_E);
    expect(state.phase).toBe("drawAfterKan");
    expect(state.chankanTile).toBeNull();
  });

  it("ends the round, and the result names the kan tile", () => {
    const pond: Tile[] = ["9p"]; // not this one
    const state = play(start([QUIET, WAITS_E, QUIET], { discards: [pond, [], [], []] }), ADD_E, RON);
    expect(state.phase).toBe("over");
    expect(state.result).toMatchObject({ type: "ron", winners: [2], from: 0, tile: "E" });
  });

  it("never turns over the dora of a robbed kan", () => {
    expect(play(start([QUIET, WAITS_E, QUIET]), ADD_E, RON).doraCount).toBe(1);
  });

  it("remembers that the win was on a kan", () => {
    expect(play(start([QUIET, WAITS_E, QUIET]), ADD_E, RON).chankanTile).toBe("E");
  });

  it("goes ahead with the kan when everyone passes", () => {
    const state = play(start([WAITS_E, ORPHANS, QUIET]), ADD_E, PASS, PASS);
    expect(state.phase).toBe("drawAfterKan");
    expect(state.turn).toBe(0);
    expect(state.callers).toEqual([]);
    expect(state.chankanTile).toBeNull();
    expect(play(state, DRAW).hands[0]!.at(-1)).toBe("C");
  });

  it("makes you furiten if you pass", () => {
    const state = play(start([QUIET, WAITS_E, QUIET]), ADD_E, PASS);
    expect(isFuriten(state, 2)).toBe(true);
  });

  it("is not offered to a furiten player", () => {
    const state = play(start([QUIET, WAITS_E, QUIET], { discards: [[], [], ["E"], []] }), ADD_E);
    expect(state.phase).toBe("drawAfterKan");
  });

  it("is not offered to the player the pon was called from, who is furiten", () => {
    // North threw the E that East ponned.
    expect(play(start([QUIET, QUIET, WAITS_E]), ADD_E).phase).toBe("drawAfterKan");
  });

  it("goes back to normal for the next discard", () => {
    // After the kan, East throws a C and West wins on that instead.
    const state = play(start([QUIET, "123m 456p 789s PPP C", QUIET]), ADD_E, DRAW, discard("C"), RON);
    expect(state.result).toMatchObject({ type: "ron", winners: [2], from: 0, tile: "C" });
    expect(state.chankanTile).toBeNull();
  });
});

describe("robbing a closed kan", () => {
  const ORPHANS = "19m 19p 19s SWNPFC C";
  const start = (others: string[]) => eastHolding("123m 456p 789s EEEE C", {}, others);

  it("is allowed for thirteen orphans", () => {
    const state = play(start([QUIET, ORPHANS, QUIET]), KAN_E);
    expect(state.phase).toBe("ron");
    expect(state.callers).toEqual([2]);
    expect(play(state, RON).result).toMatchObject({ type: "ron", winners: [2], from: 0, tile: "E" });
  });

  it("goes ahead with the kan if they pass", () => {
    expect(play(start([QUIET, ORPHANS, QUIET]), KAN_E, PASS).phase).toBe("drawAfterKan");
  });

  it("is not allowed for any other hand", () => {
    // East kans 4s while West waits for 1s and 4s.
    const kan: Action = { type: "closedKan", consumed: ["4s", "4s", "4s", "4s"] };
    const state = eastHolding("123m 456p 789s 4444s C", {}, [QUIET, "123m 456p 23s SSS NN", QUIET]);
    expect(play(state, kan).phase).toBe("drawAfterKan");
  });
});
