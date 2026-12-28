// Spec for furiten when you couldn't win, in src/round.ts. Your job: make these pass.
//
// You already get furiten when you PASS on a ron, until your own next discard. The same
// happens if a tile you're waiting for goes by and you couldn't say ron at all, because
// that tile gives you no yaku.
//
// Example: you have 23m, so you wait for 1m and 4m, and your only yaku is tanyao. Somebody
// throws a 1m: complete, but no tanyao, so you're not asked. Then the next player throws a
// 4m. That one does give you tanyao, but you're furiten now, so you can't win on it.
//
// So when a tile is thrown, everybody else who waits for it and isn't asked about ron gets
// passedRon = true. It ends the same way as before: with your own next discard, or never
// if you're in riichi.
//
// The tile of an added kan counts in the same way. The tiles of a closed kan don't.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { applyAction, isFuriten, startRound, type Action, type RoundState } from "./round.js";
import { STANDARD_RULES, type YakuRules } from "./rules.js";
import type { Tile } from "./tiles.js";

const SEED = 2026;
const DRAW: Action = { type: "draw" };
const RON: Action = { type: "ron" };
const PASS: Action = { type: "pass" };
const discard = (tile: Tile): Action => ({ type: "discard", tile });
const pon = (tile: Tile, from: number): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from });

const QUIET = "2299p 2299s SWNPF"; // does nothing with the tiles thrown here

// West waits for 1m and 4m, but only the 4m gives a yaku (tanyao).
const WEST = "23m 456p 678p 55s";
const WEST_MELDS = [[], [], [pon("6s", 1)], []];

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

/** East throws this tile. After that the players draw the tiles in `draws`. */
function eastThrows(tile: Tile, draws: Tile[] = [], changes: Partial<RoundState> = {}): RoundState {
  const start = startRound(SEED);
  const state: RoundState = deepFreeze({
    ...start,
    hands: [[...parseHand("123m 456p 789s EEE C"), tile], ...[QUIET, WEST, QUIET].map(parseHand)],
    melds: WEST_MELDS,
    liveWall: [...draws, ...start.liveWall.slice(draws.length)],
    phase: "discard" as const,
    ...changes,
  });
  return play(state, discard(tile));
}

describe("a tile you wait for goes by, and you have no yaku for it", () => {
  it("makes you furiten", () => {
    const state = eastThrows("1m");
    expect(state.phase).toBe("draw");
    expect(state.passedRon).toEqual([false, false, true, false]);
    expect(isFuriten(state, 2)).toBe(true);
  });

  it("stops you winning on the next player's tile, even though that one has a yaku", () => {
    expect(eastThrows("4m").phase).toBe("ron");
    const state = play(eastThrows("1m", ["4m"]), DRAW, discard("4m"));
    expect(state.phase).toBe("call"); // West can still chi it
    expect(state.callers).toEqual([2]);
  });

  it("is over once you have discarded", () => {
    const thrown = play(eastThrows("1m", ["S", "F", "4m"]), DRAW, discard("S"), DRAW, discard("F"));
    expect(thrown.passedRon).toEqual([false, false, false, false]);
    expect(play(thrown, DRAW, discard("4m")).callers).toEqual([2]);
  });

  it("counts if the tile is a red five", () => {
    // West waits for 5s and 8s. The pon of N means there's never a yaku.
    const hands = [[...parseHand("123m 456p 789s EEE C"), "5sr" as Tile], ...[QUIET, "67s 123m 456p 88p", QUIET].map(parseHand)];
    const state = eastThrows("5sr", [], { hands, melds: [[], [], [pon("N", 1)], []] });
    expect(state.passedRon).toEqual([false, false, true, false]);
  });

  it("does nothing for a tile you don't wait for", () => {
    expect(eastThrows("C").passedRon).toEqual([false, false, false, false]);
  });

  it("does nothing to the player who threw the tile", () => {
    // East throws one of their own waits, right after drawing it.
    const hands = ["23m 456p 789s 55s 1m", QUIET, QUIET, QUIET].map(parseHand);
    const state = eastThrows("1m", [], { hands, melds: [[pon("N", 3)], [], [], []] });
    expect(state.passedRon[0]).toBe(false);
  });
});

describe("when somebody else can win on that tile", () => {
  // North wins on the 1m, thanks to PPP. West waits for it too, but without a yaku.
  const hands = [[...parseHand("123m 456p 789s EEE C"), "1m" as Tile], ...[QUIET, WEST, "23m 456p 789s PPP 55s"].map(parseHand)];
  const start = () => eastThrows("1m", [], { hands });

  it("only asks the player who can win", () => {
    expect(start().callers).toEqual([3]);
    expect(play(start(), RON).result).toMatchObject({ type: "ron", winners: [3], from: 0, tile: "1m" });
  });

  it("doesn't make the player who is asked furiten before they answer", () => {
    expect(start().passedRon).toEqual([false, false, true, false]);
  });

  it("makes both furiten if that player passes", () => {
    expect(play(start(), PASS).passedRon).toEqual([false, false, true, true]);
  });
});

describe("the tile of a kan", () => {
  // Robbing a kan is a yaku itself (chankan), so this can only happen if it's switched off.
  const rules: YakuRules = { ...STANDARD_RULES, chankan: { on: false, closed: 1, open: 1 } };

  it("counts for an added kan, if chankan is switched off", () => {
    const hands = ["456p 789s EE 9m 1m C", QUIET, WEST, QUIET].map(parseHand);
    const melds = [[pon("1m", 3)], [], [pon("6s", 1)], []];
    const state = play({ ...eastThrows("C"), hands, melds, rules, turn: 0, phase: "discard" }, { type: "addedKan", tile: "1m" });
    expect(state.phase).toBe("drawAfterKan");
    expect(state.passedRon).toEqual([false, false, true, false]);
  });

  it("doesn't count for a closed kan", () => {
    const hands = ["1111m 456p 789s EE 9m C", QUIET, WEST, QUIET].map(parseHand);
    const state = play({ ...eastThrows("C"), hands, turn: 0, phase: "discard" }, { type: "closedKan", consumed: ["1m", "1m", "1m", "1m"] });
    expect(state.phase).toBe("drawAfterKan");
    expect(state.passedRon).toEqual([false, false, false, false]);
  });
});
