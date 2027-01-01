// Spec for the end of the wall. Your job: make these pass.
//
// When the last discard isn't ronned, everybody says whether they're tenpai. You may say
// noten even if you ARE tenpai, for example to hide your hand. Only a player in riichi has to
// show it.
//
// New phase:          "declare"     waiting for callers[0] to say tenpai or noten
// New actions:        { type: "declareTenpai" }, { type: "declareNoten" }
// New in RoundState:  tenpaiDeclared: boolean[]     who has said tenpai, all false at the start
//
// Everybody gets asked, starting with East, also if noten is all they can say.
//
//   "discard" or "ron"  --the wall is empty and nobody won-->  "declare"
//   "declare"  --declareTenpai/declareNoten-->  "declare"   if somebody still has to answer
//                                 "over"      if not
//
// The result is now { type: "exhaustiveDraw", tenpai: boolean[] }.
// (One more field comes in nagashi.test.ts.)
import { describe, expect, it } from "vitest";
import { parseHand } from "./hand.js";
import { actingSeat, applyAction, legalActions, startRound, type Action, type RoundState } from "./round.js";
import { STANDARD_TABLE } from "./rules.js";
import type { Tile } from "./tiles.js";

const TENPAI: Action = { type: "declareTenpai" };
const NOTEN: Action = { type: "declareNoten" };
const QUIET = "1199m 1199p 19s SWP"; // noten
const READY = "123m 456p 789s FFF 5s"; // tenpai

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

/** East throws the last tile of the round, a C. */
function lastDiscard(hands: [string, string, string, string], changes: Partial<RoundState> = {}): RoundState {
  const [east, ...others] = hands.map(parseHand);
  const state: RoundState = deepFreeze({
    ...startRound(2026),
    hands: [[...east!, "C" as Tile], ...others],
    discards: [["2m"], ["2m"], ["2m"], ["2m"]] as Tile[][],
    liveWall: [],
    phase: "discard" as const,
    ...changes,
  });
  return play(state, { type: "discard", tile: "C" });
}

describe("when the wall runs out", () => {
  it("asks everybody, starting with East", () => {
    const state = lastDiscard([QUIET, READY, QUIET, READY]);
    expect(startRound(2026).tenpaiDeclared).toEqual([false, false, false, false]);
    expect(state.phase).toBe("declare");
    expect(state.result).toBeNull();
    expect(state.callers).toEqual([0, 1, 2, 3]);
    expect(actingSeat(state)).toBe(0);
    expect(actingSeat(play(state, NOTEN))).toBe(1);
  });

  it("starts with East, whoever threw the last tile", () => {
    const state: RoundState = deepFreeze({
      ...startRound(2026),
      hands: [QUIET, QUIET, QUIET + "C", QUIET].map(parseHand),
      discards: [["2m"], ["2m"], ["2m"], ["2m"]] as Tile[][],
      liveWall: [],
      turn: 2,
      phase: "discard" as const,
    });
    expect(play(state, { type: "discard", tile: "C" }).callers).toEqual([0, 1, 2, 3]);
  });

  it("asks only after everybody has passed on a ron", () => {
    const state = lastDiscard([QUIET, "123m 456p 789s FFF C", QUIET, QUIET]);
    expect(state.phase).toBe("ron");
    expect(play(state, { type: "pass" }).phase).toBe("declare");
    expect(play(state, { type: "ron" }).phase).toBe("over");
  });
});

describe("what you can say", () => {
  it("is either one if you're tenpai", () => {
    const actions = legalActions(lastDiscard([READY, QUIET, QUIET, QUIET]));
    expect(actions).toHaveLength(2);
    expect(actions).toEqual(expect.arrayContaining([TENPAI, NOTEN]));
  });

  it("is only noten if you're not", () => {
    const state = lastDiscard([QUIET, READY, READY, READY]);
    expect(legalActions(state)).toEqual([NOTEN]);
    expect(() => applyAction(state, TENPAI)).toThrow();
  });

  it("is only noten if you hold all four of your only wait", () => {
    expect(legalActions(lastDiscard(["1111m 234p 567s 789s", QUIET, QUIET, QUIET]))).toEqual([NOTEN]);
  });

  it("is only tenpai if you're in riichi", () => {
    const state = lastDiscard([READY, QUIET, QUIET, QUIET], { riichi: [true, false, false, false] });
    expect(legalActions(state)).toEqual([TENPAI]);
    expect(() => applyAction(state, NOTEN)).toThrow();
  });

  it("follows the rule for quads in seven pairs", () => {
    const hands: [string, string, string, string] = ["1111m 3377m 88s PP N", QUIET, QUIET, QUIET];
    expect(legalActions(lastDiscard(hands))).toEqual([NOTEN]);
    expect(legalActions(lastDiscard(hands, { table: { ...STANDARD_TABLE, quadChiitoi: true } }))).toContainEqual(TENPAI);
  });

  it("is nothing before the wall is empty", () => {
    const state = startRound(2026);
    expect(() => applyAction(state, TENPAI)).toThrow();
    expect(() => applyAction(state, NOTEN)).toThrow();
  });
});

describe("the result", () => {
  it("comes after the last answer, and says who said tenpai", () => {
    const three = play(lastDiscard([READY, QUIET, READY, QUIET]), TENPAI, NOTEN, TENPAI);
    expect(three.phase).toBe("declare");
    const state = play(three, NOTEN);
    expect(state.phase).toBe("over");
    expect(state.callers).toEqual([]);
    expect(state.result).toMatchObject({ type: "exhaustiveDraw", tenpai: [true, false, true, false] });
  });

  it("goes by what you said, not by your hand", () => {
    const state = play(lastDiscard([READY, QUIET, READY, QUIET]), NOTEN, NOTEN, TENPAI, NOTEN);
    expect(state.result).toMatchObject({ tenpai: [false, false, true, false] });
  });
});
