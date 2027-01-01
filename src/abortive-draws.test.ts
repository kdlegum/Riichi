// Spec for the four draws that end a round early. Your job: make these pass.
//
// Each has its own switch in TableRules, all on in STANDARD_TABLE:
//
//   nineTerminals  九種九牌   On your very first turn, if nobody has called or kanned anything
//                            and your 14 tiles have 9 or more DIFFERENT terminals and honours,
//                            you may end the round. It's your choice: a new action,
//                            { type: "declareNineTerminals" }.
//   fourWinds      四風連打   Everybody's first discard is the same wind, without any calls.
//   fourRiichi     四家立直   All four players are in riichi.
//   fourKans       四槓散了   There are four kans, made by two or more players. The round ends
//                            with the next discard, so the last kan still gets its extra tile
//                            and can win with it. If one player made all four, play goes on.
//
// The last three happen by themselves, right after a discard. A ron on that discard comes
// first: the round is only a draw if nobody wins on it.
//
// New RoundResult:  { type: "abortiveDraw",
//                     reason: "nineTerminalDraw" | "fourWindDraw" | "fourRiichiDraw" | "fourKanDraw" }
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { applyAction, legalActions, startRound, type Action, type RoundState } from "./round.js";
import { STANDARD_TABLE, type TableRules } from "./rules.js";
import type { Tile } from "./tiles.js";

const DRAW: Action = { type: "draw" };
const RON: Action = { type: "ron" };
const PASS: Action = { type: "pass" };
const NINE: Action = { type: "declareNineTerminals" };
const discard = (tile: Tile): Action => ({ type: "discard", tile });
const riichi = (tile: Tile): Action => ({ type: "riichi", tile });
const kanOf = (tile: Tile): Meld => ({ type: "closedKan", consumed: [tile, tile, tile, tile] });
const off = (rule: keyof TableRules): TableRules => ({ ...STANDARD_TABLE, [rule]: false });

const QUIET = "2255m 2255p 55s SWP"; // does nothing with the tiles thrown here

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

/** This seat has to discard, holding this hand. The others have QUIET, unless you change it. */
function holding(seat: number, hand: string, changes: Partial<RoundState> = {}): RoundState {
  return deepFreeze({
    ...startRound(2026),
    hands: [QUIET, QUIET, QUIET, QUIET].with(seat, hand).map(parseHand),
    turn: seat,
    phase: "discard" as const,
    ...changes,
  });
}

const abortedBy = (reason: string) => ({ phase: "over", callers: [], result: { type: "abortiveDraw", reason } });

it("all four are on in the standard rules", () => {
  expect(STANDARD_TABLE).toMatchObject({ nineTerminals: true, fourWinds: true, fourRiichi: true, fourKans: true });
});

describe("nine terminals", () => {
  const NINE_KINDS = "19m 19p 19s ESW 2345m 5p";

  it("is offered on your first turn, next to the discards", () => {
    const state = holding(0, NINE_KINDS);
    expect(legalActions(state)).toContainEqual(NINE);
    expect(legalActions(state)).toContainEqual(discard("5p"));
  });

  it("ends the round", () => {
    expect(play(holding(0, NINE_KINDS), NINE)).toMatchObject(abortedBy("nineTerminalDraw"));
  });

  it("needs nine different ones", () => {
    const state = holding(0, "1199m 19p 19s ES 2345m"); // ten tiles, but eight kinds
    expect(legalActions(state)).not.toContainEqual(NINE);
    expect(() => applyAction(state, NINE)).toThrow();
  });

  it("works for the other players on their own first turn", () => {
    expect(legalActions(holding(2, NINE_KINDS, { discards: [["3m"], ["3m"], [], []] }))).toContainEqual(NINE);
  });

  it("is not offered on your second turn", () => {
    expect(legalActions(holding(0, NINE_KINDS, { discards: [["3m"], ["3m"], ["3m"], ["3m"]] }))).not.toContainEqual(NINE);
  });

  it("is not offered once somebody has called or kanned", () => {
    expect(legalActions(holding(2, NINE_KINDS, { melds: [[], [kanOf("8s")], [], []] }))).not.toContainEqual(NINE);
  });

  it("can be switched off", () => {
    const state = holding(0, NINE_KINDS, { table: off("nineTerminals") });
    expect(legalActions(state)).not.toContainEqual(NINE);
    expect(() => applyAction(state, NINE)).toThrow();
  });
});

describe("four winds", () => {
  // North throws the fourth N.
  const HAND = "123m 456p 789s EEE 8s N";
  const NNN: Tile[][] = [["N"], ["N"], ["N"], []];

  it("ends the round when everybody's first discard is the same wind", () => {
    expect(play(holding(3, HAND, { discards: NNN }), discard("N"))).toMatchObject(abortedBy("fourWindDraw"));
  });

  it("also counts if the last one is a riichi", () => {
    expect(play(holding(3, HAND, { discards: NNN }), riichi("N"))).toMatchObject(abortedBy("fourWindDraw"));
  });

  it("goes on in every other case", () => {
    const phase = (tile: Tile, discards: Tile[][], changes: Partial<RoundState> = {}, hand = HAND) =>
      play(holding(3, hand, { discards, ...changes }), discard(tile)).phase;
    expect(phase("N", [["N"], ["N"], ["S"], []])).toBe("draw"); // not the same wind
    expect(phase("C", [["C"], ["C"], ["C"], []], {}, "123m 456p 789s EEE 8s C")).toBe("draw"); // a dragon
    expect(phase("N", [["N"], ["N"], ["N"], ["3m"]])).toBe("draw"); // North's second discard
    expect(phase("N", NNN, { melds: [[], [kanOf("1s")], [], []] })).toBe("draw"); // there's a kan
    expect(phase("N", NNN, { table: off("fourWinds") })).toBe("draw"); // switched off
  });
});

describe("four riichi", () => {
  // North is the last one to declare. South waits for the N, or for the 8s.
  const HAND = "123m 456p 789s EEE 8s N";
  const others = { discards: [["3m"], ["3m"], ["3m"], ["3m"]] as Tile[][], riichi: [true, true, true, false] };
  const southWaitsFor = (tile: string) => ({ hands: [QUIET, "123m 456p 789s FFF" + tile, QUIET, HAND].map(parseHand) });

  it("ends the round when the last player declares", () => {
    expect(play(holding(3, HAND, others), riichi("N"))).toMatchObject(abortedBy("fourRiichiDraw"));
  });

  it("isn't a draw if somebody wins on that tile", () => {
    const state = play(holding(3, HAND, { ...others, ...southWaitsFor("N") }), riichi("N"));
    expect(state.phase).toBe("ron");
    expect(play(state, RON).result).toMatchObject({ type: "ron", winners: [1] });
  });

  it("is a draw if they pass on it", () => {
    const state = play(holding(3, HAND, { ...others, ...southWaitsFor("N") }), riichi("N"), PASS);
    expect(state).toMatchObject(abortedBy("fourRiichiDraw"));
  });

  it("goes on with three, or without the riichi", () => {
    expect(play(holding(3, HAND, { ...others, riichi: [true, false, true, false] }), riichi("N")).phase).toBe("draw");
    expect(play(holding(3, HAND, others), discard("N")).phase).toBe("draw");
  });

  it("can be switched off", () => {
    const state = play(holding(3, HAND, { ...others, table: off("fourRiichi") }), riichi("N"));
    expect(state.phase).toBe("draw");
    expect(state.riichi).toEqual([true, true, true, true]);
  });
});

describe("four kans", () => {
  // East holds EEEE and makes the last kan, then throws the C.
  const KAN_E: Action = { type: "closedKan", consumed: ["E", "E", "E", "E"] };
  const eastKans = (melds: Meld[][], changes: Partial<RoundState> = {}) => {
    const deadWall = startRound(2026).deadWall.with(melds.flat().length, "3s"); // the extra tile
    return play(holding(0, "123m 456p 789s EEEE C", { melds, deadWall, ...changes }), KAN_E, DRAW);
  };
  const SHARED = [[], [kanOf("1s"), kanOf("9m")], [kanOf("N")], []];

  it("ends the round with the next discard", () => {
    const state = eastKans(SHARED);
    expect(state.phase).toBe("discard");
    expect(play(state, discard("C"))).toMatchObject(abortedBy("fourKanDraw"));
  });

  it("still lets you win with the extra tile", () => {
    const deadWall = startRound(2026).deadWall.with(3, "C");
    const state = eastKans(SHARED, { deadWall });
    expect(play(state, { type: "tsumo" }).result).toMatchObject({ type: "tsumo", winner: 0 });
  });

  it("isn't a draw if somebody wins on the discard", () => {
    const hands = ["123m 456p 789s EEEE C", QUIET, QUIET, "123m 456p 789s FFF C"].map(parseHand);
    const state = play(eastKans(SHARED, { hands }), discard("C"));
    expect(state.phase).toBe("ron");
    expect(play(state, PASS)).toMatchObject(abortedBy("fourKanDraw"));
  });

  it("goes on when one player made all four", () => {
    const state = holding(0, "9s C", { melds: [[kanOf("1s"), kanOf("1p"), kanOf("N"), kanOf("E")], [], [], []] });
    expect(play(state, discard("C")).phase).toBe("draw");
  });

  it("goes on after only three", () => {
    expect(play(eastKans([[], [kanOf("1s")], [kanOf("N")], []]), discard("C")).phase).toBe("draw");
  });

  it("can be switched off", () => {
    expect(play(eastKans(SHARED, { table: off("fourKans") }), discard("C")).phase).toBe("draw");
  });
});
