// Spec for two extra yaku that have to do with riichi. Your job: make these pass.
//
// Both are switched off in STANDARD_RULES.
//
// Part 1: 燕返し, tsubamegaeshi (1 han, open or closed)
//
//   Ron on the tile somebody declares riichi with. It can be your only yaku, so the round has
//   to know about it BEFORE it works out who can ron. New in RoundState:
//
//     riichiDiscard: boolean     was the last discard a riichi declaration?
//
//   It's false again once somebody draws or calls.
//
// Part 2: open riichi (1 han on top of riichi, closed only)
//
//   A riichi where you show everybody your hand. You still get riichi (or double riichi) as
//   well, so in total it's 2 han, or 3 for a double riichi.
//
//   New Action:         { type: "openRiichi", tile: Tile }
//   New in RoundState:  openRiichi: boolean[]      one per seat
//
//   It works just like riichi in every other way: same tiles, same rules, ippatsu too.
//   legalActions only offers it if the rules have openRiichi on.
//
// Part 3: no dealing into an open riichi
//
//   If somebody is in open riichi, the others can't throw a tile that player could ron:
//   legalActions doesn't offer it, and applyAction throws an error. That goes for the tile you
//   declare riichi with too, and you can't add that tile to a pon either.
//
//   You CAN throw it when:
//     - you're in riichi yourself, because then you have no choice
//     - every tile you could throw is one of those tiles
//     - the player in open riichi is furiten, because then they can't ron anyway
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand, sortHand } from "./hand.js";
import { bestScore } from "./points.js";
import { applyAction, legalActions, startRound, winOf, type Action, type RoundState } from "./round.js";
import { STANDARD_RULES, type YakuRules } from "./rules.js";
import type { Tile } from "./tiles.js";

const SEED = 2026;
const DRAW: Action = { type: "draw" };
const PASS: Action = { type: "pass" };
const discard = (tile: Tile): Action => ({ type: "discard", tile });
const riichi = (tile: Tile): Action => ({ type: "riichi", tile });
const openRiichi = (tile: Tile): Action => ({ type: "openRiichi", tile });

const QUIET = "2299p 2299s SWNPF"; // does nothing with the tiles thrown here
const RULES: YakuRules = {
  ...STANDARD_RULES,
  tsubamegaeshi: { on: true, closed: 1, open: 1 },
  openRiichi: { on: true, closed: 1, open: 0 },
};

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

/** East has these tiles and has to discard. It's nobody's first turn. Both yaku are on. */
function eastHolding(hand: string, others: [string, string, string] = [QUIET, QUIET, QUIET], changes: Partial<RoundState> = {}): RoundState {
  return deepFreeze({
    ...startRound(SEED, RULES),
    hands: [hand, ...others].map(parseHand),
    discards: [["9m"], ["9m"], ["9m"], ["9m"]] as Tile[][],
    phase: "discard" as const,
    ...changes,
  });
}

/** The names of the yaku this seat would win with right now. */
function yakuNames(state: RoundState, seat: number): string[] {
  const score = bestScore(winOf(state, seat), state.rules);
  return score === null ? [] : score.reading.yaku.map((yaku) => yaku.name).sort();
}

const READY = "123m 456p 789s NNN 5s 4m"; // riichi with the 4m, waits for 5s
const NO_YAKU = "23m 456p 789s NNN 55s"; // waits for 1m and 4m

describe("part 1: tsubamegaeshi", () => {
  it("is in the rules, but switched off", () => {
    expect(STANDARD_RULES.tsubamegaeshi).toEqual({ on: false, closed: 1, open: 1 });
    expect(startRound(SEED).riichiDiscard).toBe(false);
  });

  it("is a yaku for a ron on a riichi tile, even without any other", () => {
    const state = play(eastHolding(READY, [QUIET, NO_YAKU, QUIET]), riichi("4m"));
    expect(state.phase).toBe("ron");
    expect(state.callers).toEqual([2]);
    expect(yakuNames(state, 2)).toEqual(["tsubamegaeshi"]);
  });

  it("is not there for a normal discard", () => {
    const state = play(eastHolding(READY, [QUIET, NO_YAKU, QUIET]), discard("4m"));
    expect(state.phase).not.toBe("ron");
    expect(state.riichiDiscard).toBe(false);
  });

  it("is over once the next player has drawn", () => {
    const { liveWall } = startRound(SEED);
    const state = play(eastHolding(READY, [QUIET, "23m 456p 789s PPP 55s", QUIET], { liveWall: liveWall.with(0, "4m") }), riichi("4m"), PASS);
    expect(state.riichiDiscard).toBe(true);
    expect(play(state, DRAW).riichiDiscard).toBe(false);
  });

  it("is over once somebody has called the tile", () => {
    const start = eastHolding(READY, [QUIET, "44m 1199p 19s SWPFC", "123m 456p 789s PPP F"]);
    const called = play(start, riichi("4m"), { type: "pon", consumed: ["4m", "4m"] });
    expect(called.riichiDiscard).toBe(false);
    expect(yakuNames(play(called, discard("F")), 3)).toEqual(["haku"]);
  });

  it("is off in the standard rules", () => {
    const state = play(eastHolding(READY, [QUIET, NO_YAKU, QUIET], { rules: STANDARD_RULES }), riichi("4m"));
    expect(state.phase).not.toBe("ron");
  });
});

describe("part 2: open riichi", () => {
  const openTiles = (state: RoundState) =>
    sortHand(legalActions(state).flatMap((action) => (action.type === "openRiichi" ? [action.tile] : [])));

  it("is in the rules, but switched off", () => {
    expect(STANDARD_RULES.openRiichi).toEqual({ on: false, closed: 1, open: 0 });
    expect(startRound(SEED).openRiichi).toEqual([false, false, false, false]);
  });

  it("is offered for the same tiles as riichi", () => {
    const actions = legalActions(eastHolding(READY));
    expect(openTiles(eastHolding(READY))).toEqual(["1m", "4m", "5s"]);
    expect(actions).toContainEqual(riichi("4m"));
  });

  it("is only offered if the rules have it on", () => {
    const state = eastHolding(READY, undefined, { rules: STANDARD_RULES });
    expect(openTiles(state)).toEqual([]);
    expect(legalActions(state)).toContainEqual(riichi("4m"));
    expect(() => applyAction(state, openRiichi("4m"))).toThrow();
  });

  it("can't be declared with a tile that doesn't leave you tenpai", () => {
    expect(() => applyAction(eastHolding(READY), openRiichi("N"))).toThrow();
  });

  it("puts you in riichi, with ippatsu", () => {
    const state = play(eastHolding(READY), openRiichi("4m"));
    expect(state.openRiichi).toEqual([true, false, false, false]);
    expect(state.riichi).toEqual([true, false, false, false]);
    expect(state.ippatsu).toEqual([true, false, false, false]);
    expect(state.discards[0]).toEqual(["9m", "4m"]);
  });

  it("doesn't happen with a normal riichi", () => {
    expect(play(eastHolding(READY), riichi("4m")).openRiichi).toEqual([false, false, false, false]);
  });

  it("counts on top of riichi", () => {
    const state = eastHolding("123m 456p 789s NNN 55s", undefined, {
      riichi: [true, false, false, false],
      openRiichi: [true, false, false, false],
    });
    expect(yakuNames(state, 0)).toEqual(["openRiichi", "riichi", "tsumo"]);
  });

  it("can be a double riichi", () => {
    const state = play(eastHolding(READY, undefined, { discards: [[], [], [], []] }), openRiichi("4m"));
    expect(state.doubleRiichi[0]).toBe(true);
    expect(state.openRiichi[0]).toBe(true);
  });

  it("can be hit by tsubamegaeshi too", () => {
    const state = play(eastHolding(READY, [QUIET, NO_YAKU, QUIET]), openRiichi("4m"));
    expect(yakuNames(state, 2)).toEqual(["tsubamegaeshi"]);
  });
});

describe("part 3: no dealing into an open riichi", () => {
  // West is in open riichi and waits for 1m and 4m.
  const OPEN = { riichi: [false, false, true, false], openRiichi: [false, false, true, false] };
  const facingOpen = (hand: string, changes: Partial<RoundState> = {}) => eastHolding(hand, [QUIET, NO_YAKU, QUIET], { ...OPEN, ...changes });
  const canThrow = (state: RoundState) =>
    sortHand([...new Set(legalActions(state).flatMap((action) => (action.type === "discard" ? [action.tile] : [])))]);

  it("takes away the tiles that player waits for", () => {
    const state = facingOpen("1344m 456p 789s EEC C");
    expect(canThrow(state)).toEqual(sortHand(["3m", "4p", "5p", "6p", "7s", "8s", "9s", "E", "C"]));
    expect(() => applyAction(state, discard("4m"))).toThrow();
    expect(play(state, discard("3m")).discards[0]).toEqual(["9m", "3m"]);
  });

  it("doesn't happen with a normal riichi", () => {
    const state = facingOpen("1344m 456p 789s EEC C", { openRiichi: [false, false, false, false] });
    expect(canThrow(state)).toContain("4m");
    expect(play(state, discard("4m")).phase).toBe("ron");
  });

  it("works wherever the two players sit", () => {
    // It's North's turn, and South is in open riichi.
    const state = eastHolding(QUIET, [NO_YAKU, QUIET, "1344m 456p 789s EEC C"], {
      riichi: [false, true, false, false],
      openRiichi: [false, true, false, false],
      turn: 3,
    });
    expect(canThrow(state)).not.toContain("4m");
    expect(() => applyAction(state, discard("4m"))).toThrow();
  });

  it("takes away a red five as well", () => {
    const state = eastHolding("13m 406p 789s EECC 9p", [QUIET, "34p 456m 789s NNN 55s", QUIET], OPEN); // waits for 2p and 5p
    expect(canThrow(state)).not.toContain("5pr");
    expect(() => applyAction(state, discard("5pr"))).toThrow();
  });

  it("goes for the tile you declare riichi with", () => {
    // Both leave East tenpai, but the 4m would deal in.
    const actions = legalActions(facingOpen(READY));
    expect(actions).toContainEqual(riichi("5s"));
    expect(actions).not.toContainEqual(riichi("4m"));
    expect(actions).not.toContainEqual(openRiichi("4m"));
  });

  it("goes for adding a tile to a pon", () => {
    const melds: Meld[][] = [[{ type: "pon", called: "4m", consumed: ["4m", "4m"], from: 3 }], [], [], []];
    const kan: Action = { type: "addedKan", tile: "4m" };
    expect(legalActions(facingOpen("456p 789s EE 9m 4m C", { melds }))).not.toContainEqual(kan);
    expect(legalActions(facingOpen("456p 789s EE 9m 4m C", { melds, openRiichi: [false, false, false, false] }))).toContainEqual(kan);
  });

  it("doesn't stop you if you're in riichi yourself", () => {
    const state = facingOpen(READY, { riichi: [true, false, true, false] });
    expect(legalActions(state)).toEqual([discard("4m")]);
    expect(play(state, discard("4m")).phase).toBe("ron");
  });

  it("doesn't stop you if you have nothing else to throw", () => {
    const melds: Meld[][] = [["E", "S", "F", "C"].map((tile): Meld => ({ type: "pon", called: tile as Tile, consumed: [tile as Tile, tile as Tile], from: 3 })), [], [], []];
    const state = facingOpen("1m 4m", { melds });
    expect(canThrow(state)).toEqual(["1m", "4m"]);
    expect(play(state, discard("4m")).phase).toBe("ron");
  });

  it("doesn't stop you if that player is furiten", () => {
    const state = facingOpen("1344m 456p 789s EEC C", { discards: [["9m"], ["9m"], ["1m"], ["9m"]] });
    expect(canThrow(state)).toContain("4m");
    expect(play(state, discard("4m")).phase).not.toBe("ron");
  });

  it("doesn't stop the player in open riichi", () => {
    // It's West's own turn, and they drew a tile they don't want.
    const state: RoundState = { ...facingOpen(QUIET), hands: [QUIET, QUIET, `${NO_YAKU} C`, QUIET].map(parseHand), turn: 2 };
    expect(legalActions(state)).toEqual([discard("C")]);
  });
});
