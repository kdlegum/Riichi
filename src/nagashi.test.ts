// Spec for 流し満貫. Your job: make these pass.
//
// You get it when the wall runs out, if every tile you threw is a terminal or an honour, and
// nobody called any of them. Calling tiles yourself is fine. More than one player can have it.
//
// It has a switch in TableRules, on in STANDARD_TABLE:  nagashiMangan: boolean
//
// The result says who has it, as a list of seats:
//
//   { type: "exhaustiveDraw", tenpai: boolean[], nagashiMangan: number[] }
//
// It has nothing to do with being tenpai: everybody still gets asked, as before.
// The points come in part 3.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { applyAction, startRound, type Action, type RoundState } from "./round.js";
import { STANDARD_TABLE } from "./rules.js";
import type { Tile } from "./tiles.js";

const NOTEN: Action = { type: "declareNoten" };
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

/** East throws the last tile, and everybody says noten. Who gets nagashi mangan? */
function nagashi(lastTile: Tile, discards: Tile[][], changes: Partial<RoundState> = {}): number[] | null {
  const state: RoundState = deepFreeze({
    ...startRound(2026),
    hands: [[...parseHand(QUIET), lastTile], parseHand(QUIET), parseHand(QUIET), parseHand(QUIET)],
    discards,
    liveWall: [],
    phase: "discard" as const,
    ...changes,
  });
  const { result } = play(state, { type: "discard", tile: lastTile }, NOTEN, NOTEN, NOTEN, NOTEN);
  return result?.type === "exhaustiveDraw" ? result.nagashiMangan : null;
}

describe("nagashi mangan", () => {
  it("is on in the standard rules", () => {
    expect(STANDARD_TABLE.nagashiMangan).toBe(true);
  });

  it("goes to everybody who only threw terminals and honours", () => {
    expect(nagashi("N", [["1m", "E"], ["9p", "2s"], ["9p", "C"], ["5sr"]])).toEqual([0, 2]);
  });

  it("goes to nobody if everybody threw something else", () => {
    expect(nagashi("N", [["3m"], ["2s"], ["8p"], ["5s"]])).toEqual([]);
  });

  it("counts the very last tile too", () => {
    expect(nagashi("3m", [["1m", "E"], ["2s"], ["2s"], ["2s"]])).toEqual([]);
  });

  it("is lost if somebody called one of your tiles", () => {
    const pon: Meld = { type: "pon", called: "9s", consumed: ["9s", "9s"], from: 0 };
    const hands = [QUIET + "N", QUIET, "2255m 2255p 5s", QUIET].map(parseHand);
    // West called East's 9s. West only threw terminals and honours too, and still has it.
    expect(nagashi("N", [["1m"], ["2s"], ["9p"], ["2s"]], { hands, melds: [[], [], [pon], []] })).toEqual([2]);
  });

  it("goes to nobody when it's off", () => {
    const table = { ...STANDARD_TABLE, nagashiMangan: false };
    expect(nagashi("N", [["1m"], ["9p"], ["9p"], ["C"]], { table })).toEqual([]);
  });
});
