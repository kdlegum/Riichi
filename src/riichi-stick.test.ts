// Spec for the points during a round, and the riichi stick. Your job: make these pass.
//
// New in RoundState:
//   scores:       number[]   every player's points, one per seat
//   honba:        number     0 at the start
//   riichiSticks: number     sticks on the table, also from earlier rounds. 0 at the start
//
// New in TableRules:
//   startingPoints: number   25000 in STANDARD_TABLE. What everybody starts with
//
// Riichi costs 1000 points, so you need at least 1000 to declare it. The stick goes on the
// table once nobody has won on your riichi tile. If somebody does, you don't pay. If they
// only call it, you do. An open riichi costs the same.
import { describe, expect, it } from "vitest";
import { parseHand } from "./hand.js";
import { applyAction, legalActions, startRound, type Action, type RoundState } from "./round.js";
import { STANDARD_RULES, STANDARD_TABLE } from "./rules.js";
import type { Tile } from "./tiles.js";

const RIICHI_N: Action = { type: "riichi", tile: "N" };
const QUIET = "2255m 2255p 55s SWP"; // does nothing with the tiles thrown here
const READY = "123m 456p 789s EEE 8s N"; // riichi with the N, waits for 8s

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

/** East can riichi. It's nobody's first turn. */
function eastReady(changes: Partial<RoundState> = {}, south = QUIET): RoundState {
  return deepFreeze({
    ...startRound(2026),
    hands: [READY, south, QUIET, QUIET].map(parseHand),
    discards: [["3m"], ["3m"], ["3m"], ["3m"]] as Tile[][],
    phase: "discard" as const,
    ...changes,
  });
}

const types = (state: RoundState) => legalActions(state).map((action) => action.type);

describe("the start of a round", () => {
  it("has points, no honba and no sticks", () => {
    expect(startRound(2026)).toMatchObject({ scores: [25000, 25000, 25000, 25000], honba: 0, riichiSticks: 0 });
  });

  it("takes the points from the table rules", () => {
    expect(STANDARD_TABLE.startingPoints).toBe(25000);
    const table = { ...STANDARD_TABLE, startingPoints: 30000 };
    expect(startRound(2026, STANDARD_RULES, table).scores).toEqual([30000, 30000, 30000, 30000]);
  });
});

describe("the riichi stick", () => {
  it("costs 1000 points", () => {
    const state = play(eastReady({ riichiSticks: 2 }), RIICHI_N);
    expect(state.scores).toEqual([24000, 25000, 25000, 25000]);
    expect(state.riichiSticks).toBe(3);
  });

  it("is only paid once", () => {
    const state = play(eastReady(), RIICHI_N, { type: "draw" });
    const after = play(state, { type: "discard", tile: state.hands[1]!.at(-1)! });
    expect(after.scores[0]).toBe(24000);
    expect(after.riichiSticks).toBe(1);
  });

  it("isn't paid for a normal discard", () => {
    const state = play(eastReady(), { type: "discard", tile: "N" });
    expect(state.scores[0]).toBe(25000);
    expect(state.riichiSticks).toBe(0);
  });

  it("isn't paid if somebody wins on the riichi tile", () => {
    const asked = play(eastReady({}, "123m 456p 789s FFF N"), RIICHI_N);
    expect(asked.phase).toBe("ron");
    expect(asked.scores[0]).toBe(25000);
    const won = play(asked, { type: "ron" });
    expect(won.scores[0]).toBe(25000);
    expect(won.riichiSticks).toBe(0);
  });

  it("is paid once they have passed on it", () => {
    const state = play(eastReady({}, "123m 456p 789s FFF N"), RIICHI_N, { type: "pass" });
    expect(state.scores[0]).toBe(24000);
    expect(state.riichiSticks).toBe(1);
  });

  it("is paid if somebody can call the riichi tile", () => {
    const state = play(eastReady({}, "2255m 2255p 5s NNP"), RIICHI_N);
    expect(state.phase).toBe("call");
    expect(play(state, { type: "pon", consumed: ["N", "N"] })).toMatchObject({ scores: [24000, 25000, 25000, 25000], riichiSticks: 1 });
  });

  it("is paid for the riichi that makes it a draw", () => {
    const state = play(eastReady({ riichi: [false, true, true, true], riichiSticks: 3 }), RIICHI_N);
    expect(state.result).toEqual({ type: "abortiveDraw", reason: "fourRiichiDraw" });
    expect(state.scores[0]).toBe(24000);
    expect(state.riichiSticks).toBe(4);
  });

  it("needs 1000 points", () => {
    expect(types(eastReady({ scores: [1000, 33000, 33000, 33000] }))).toContain("riichi");
    const poor = eastReady({ scores: [900, 33100, 33000, 33000] });
    expect(types(poor)).not.toContain("riichi");
    expect(() => applyAction(poor, RIICHI_N)).toThrow();
  });

  it("is the same for an open riichi", () => {
    const rules = { ...STANDARD_RULES, openRiichi: { on: true, closed: 1, open: 0 } };
    expect(play(eastReady({ rules }), { type: "openRiichi", tile: "N" }).scores[0]).toBe(24000);
    expect(types(eastReady({ rules, scores: [900, 33100, 33000, 33000] }))).not.toContain("openRiichi");
  });
});
