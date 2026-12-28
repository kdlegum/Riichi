// Spec for the table rules. Your job: make these pass.
//
// YakuRules says what each yaku is worth. The other rules people disagree about go in a
// second object, in src/rules.ts:
//
//   TableRules:
//     headBump       boolean     頭ハネ: only one player can win on a tile
//     kiriageMangan  boolean     切り上げ満貫                  (kiriage.test.ts)
//     redFives       { m: number; p: number; s: number }   (red-fives.test.ts)
//     quadChiitoi    boolean     四枚使いの七対子               (quad-chiitoi.test.ts)
//
//   STANDARD_TABLE: TableRules     Mahjong Soul's: all three switches off, one red five per suit
//
// It travels the same way as the yaku rules:
//
//   RoundState.table: TableRules
//   startRound(seed, rules = STANDARD_RULES, table = STANDARD_TABLE)
//
// With headBump on, the winner is the first player after the discarder who says ron.
// Someone who passes doesn't block the players after them.
import { describe, expect, it } from "vitest";
import { parseHand } from "./hand.js";
import { applyAction, startRound, type Action, type RoundState } from "./round.js";
import { STANDARD_RULES, STANDARD_TABLE, type TableRules } from "./rules.js";
import type { Tile } from "./tiles.js";

const SEED = 2026;
const RON: Action = { type: "ron" };
const PASS: Action = { type: "pass" };
const HEAD_BUMP: TableRules = { ...STANDARD_TABLE, headBump: true };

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

describe("the table rules", () => {
  it("has Mahjong Soul's rules as the standard", () => {
    expect(STANDARD_TABLE).toMatchObject({
      headBump: false,
      kiriageMangan: false,
      redFives: { m: 1, p: 1, s: 1 },
      quadChiitoi: false,
    });
  });

  it("are kept in the round", () => {
    expect(startRound(SEED).table).toEqual(STANDARD_TABLE);
    const state = startRound(SEED, STANDARD_RULES, HEAD_BUMP);
    expect(state.table).toEqual(HEAD_BUMP);
    expect(state.rules).toEqual(STANDARD_RULES);
  });
});

describe("head bump", () => {
  // East throws a 4m, and all three others can win on it.
  const eastThrows4m = (table: TableRules): RoundState => {
    const before: RoundState = deepFreeze({
      ...startRound(SEED, STANDARD_RULES, table),
      hands: ["123m 456p 789s EEE C 4m", "23m 456p 789s PPP 55s", "4m 456p 789s FFF 234s", "35m 456p 789s CCC 22s"].map(parseHand),
      discards: [["9m"], ["9m"], ["9m"], ["9m"]] as Tile[][],
      phase: "discard" as const,
    });
    return play(before, { type: "discard", tile: "4m" });
  };

  it("lets everybody win when it's off", () => {
    const state = play(eastThrows4m(STANDARD_TABLE), RON, RON, RON);
    expect(state.result).toMatchObject({ type: "ron", winners: [1, 2, 3], from: 0 });
  });

  it("ends the round at the first ron when it's on", () => {
    const state = play(eastThrows4m(HEAD_BUMP), RON);
    expect(state.phase).toBe("over");
    expect(state.callers).toEqual([]);
    expect(state.result).toMatchObject({ type: "ron", winners: [1], from: 0, tile: "4m" });
    expect((state.result as { scores: unknown[] }).scores).toHaveLength(1);
  });

  it("goes to the next player if the first one passes", () => {
    const state = play(eastThrows4m(HEAD_BUMP), PASS, RON);
    expect(state.phase).toBe("over");
    expect(state.result).toMatchObject({ type: "ron", winners: [2] });
  });

  it("plays on if everybody passes", () => {
    expect(play(eastThrows4m(HEAD_BUMP), PASS, PASS, PASS).phase).not.toBe("over");
  });

  it("works for a robbed kan too", () => {
    const before: RoundState = deepFreeze({
      ...startRound(SEED, STANDARD_RULES, HEAD_BUMP),
      hands: ["456p 789s EEE C 4m", "23m 456p 789s PPP 55s", "23m 456p 789s FFF 22s", "1199p 1199s SWNPF"].map(parseHand),
      melds: [[{ type: "pon", called: "4m", consumed: ["4m", "4m"], from: 3 }], [], [], []],
      discards: [["9m"], ["9m"], ["9m"], ["9m"]] as Tile[][],
      phase: "discard" as const,
    });
    const state = play(before, { type: "addedKan", tile: "4m" }, RON);
    expect(state.phase).toBe("over");
    expect(state.result).toMatchObject({ winners: [1] });
  });
});
