// Spec for dora in the score, and the score in the result. Your job: make these pass.
//
// Part 1: dora are han (src/yaku.ts and src/points.ts)
//
//   Dora aren't yaku. They add han, but only to a hand that already has a yaku, and they do
//   nothing for a yakuman. Win gets a new optional field:
//
//     type Dora = { dora: number; red: number; ura: number }
//     dora?: Dora
//
//   Three separate numbers, because the win screen shows them on separate lines.
//
//   bestScore adds all three to the han of a reading, unless it's a yakuman or has no yaku.
//   Score.han is the han with the dora. The yaku in the reading don't change.
//
// Part 2: count them (winOf in src/round.ts)
//
//   dora   the dora in the whole hand (melds and the winning tile too), from doraIndicators
//   red    how many red fives are in the whole hand
//   ura    like dora, but from uraIndicators, and only for a player in riichi. Otherwise 0
//
// Part 3: the score goes in the result (src/round.ts)
//
//   { type: "tsumo", winner, score: Score }
//   { type: "ron", winners, from, tile, scores: Score[] }     in the same order as winners
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { bestScore } from "./points.js";
import { applyAction, startRound, winOf, type Action, type RoundState } from "./round.js";
import type { Tile } from "./tiles.js";
import type { Win } from "./yaku.js";

const SEED = 2026;
const RON: Action = { type: "ron" };
const PASS: Action = { type: "pass" };
const TSUMO: Action = { type: "tsumo" };
const discard = (tile: Tile): Action => ({ type: "discard", tile });
const QUIET = "2299p 2299s SWNPF"; // does nothing with the tiles thrown here

describe("part 1: dora are han", () => {
  const makeWin = (handText: string, changes: Partial<Win> = {}): Win => {
    const hand = parseHand(handText);
    return { hand, melds: [], seatWind: "N", roundWind: "S", winningTile: hand.at(-1)!, tsumo: false, ...changes };
  };
  const PINFU_TANYAO = "678m 456p 345m 88s 234s"; // 2 han

  it("adds all three kinds to the han", () => {
    expect(bestScore(makeWin(PINFU_TANYAO, { dora: { dora: 1, red: 0, ura: 0 } }))).toMatchObject({ han: 3, fu: 30, base: 960 });
    expect(bestScore(makeWin(PINFU_TANYAO, { dora: { dora: 2, red: 1, ura: 3 } }))).toMatchObject({ han: 8, base: 4000 });
  });

  it("changes nothing without dora", () => {
    expect(bestScore(makeWin(PINFU_TANYAO))).toMatchObject({ han: 2 });
    expect(bestScore(makeWin(PINFU_TANYAO, { dora: { dora: 0, red: 0, ura: 0 } }))).toMatchObject({ han: 2 });
  });

  it("doesn't put them in with the yaku", () => {
    const score = bestScore(makeWin(PINFU_TANYAO, { dora: { dora: 1, red: 0, ura: 0 } }))!;
    expect(score.reading.yaku.map((yaku) => yaku.name).sort()).toEqual(["pinfu", "tanyao"]);
  });

  it("isn't enough to win without a yaku", () => {
    expect(bestScore(makeWin("123m 456p 789s EE 24s 3s", { dora: { dora: 5, red: 1, ura: 0 } }))).toBeNull();
  });

  it("does nothing for a yakuman", () => {
    const win = makeWin("PPP FFF CCC 23m 55s 4m", { dora: { dora: 13, red: 0, ura: 0 } });
    expect(bestScore(win)).toMatchObject({ han: 13, base: 8000 });
  });

  it("stops at one yakuman for a normal hand", () => {
    expect(bestScore(makeWin(PINFU_TANYAO, { dora: { dora: 12, red: 3, ura: 12 } }))).toMatchObject({ han: 29, base: 8000 });
  });
});

/** East has these tiles and has to discard, or can win. The dora are 2m, and 5p underneath. */
function eastHolding(hand: string, others: [string, string, string] = [QUIET, QUIET, QUIET], changes: Partial<RoundState> = {}): RoundState {
  const start = startRound(SEED);
  return {
    ...start,
    hands: [hand, ...others].map(parseHand),
    discards: [["9m"], ["9m"], ["9m"], ["9m"]],
    deadWall: start.deadWall.with(4, "1m").with(5, "E").with(9, "4p").with(10, "4p"),
    phase: "discard",
    ...changes,
  };
}

const EAST_IN_RIICHI = { riichi: [true, false, false, false] };

describe("part 2: counting the dora", () => {
  it("counts the dora in the hand", () => {
    expect(winOf(eastHolding("22m 456p 789s EEE 234s"), 0).dora).toEqual({ dora: 2, red: 0, ura: 0 });
  });

  it("counts every indicator that is face up", () => {
    // The second indicator is an E, so S is dora as well.
    const hand = "22m 456p 789s SSS 234s";
    expect(winOf(eastHolding(hand), 0).dora).toMatchObject({ dora: 2 });
    expect(winOf(eastHolding(hand, undefined, { doraCount: 2 }), 0).dora).toMatchObject({ dora: 5 });
  });

  it("counts the melds", () => {
    const melds: Meld[][] = [[{ type: "pon", called: "2m", consumed: ["2m", "2m"], from: 1 }], [], [], []];
    expect(winOf(eastHolding("456p 789s EEE 55s", undefined, { melds }), 0).dora).toMatchObject({ dora: 3 });
  });

  it("counts red fives, in the hand and in the melds", () => {
    const melds: Meld[][] = [[{ type: "chi", called: "5mr", consumed: ["4m", "6m"], from: 3 }], [], [], []];
    expect(winOf(eastHolding("406p 789s EEE 55s", undefined, { melds }), 0).dora).toEqual({ dora: 0, red: 2, ura: 0 });
  });

  it("counts the winning tile of a ron", () => {
    const thrown = (tile: Tile, west: string) =>
      applyAction(eastHolding(`123m 456p 789s EEE C ${tile === "2m" ? "2m" : "0s"}`, [QUIET, west, QUIET]), discard(tile));
    expect(winOf(thrown("2m", "34m 456p 789s PPP 55s"), 2).dora).toEqual({ dora: 1, red: 0, ura: 0 });
    expect(winOf(thrown("5sr", "34s 456p 789s PPP 88s"), 2).dora).toEqual({ dora: 0, red: 1, ura: 0 });
  });

  it("counts ura only for a player in riichi", () => {
    const hand = "123m 555p 789s NNN 55s";
    expect(winOf(eastHolding(hand), 0).dora).toEqual({ dora: 1, red: 0, ura: 0 });
    expect(winOf(eastHolding(hand, undefined, EAST_IN_RIICHI), 0).dora).toEqual({ dora: 1, red: 0, ura: 3 });
  });

  it("has as many ura indicators as dora indicators", () => {
    const state = eastHolding("123m 555p 789s NNN 55s", undefined, { ...EAST_IN_RIICHI, doraCount: 2 });
    expect(winOf(state, 0).dora).toMatchObject({ ura: 6 });
  });

  it("counts a red five that is also dora twice", () => {
    expect(winOf(eastHolding("123m 406p 789s NNN 55s", undefined, EAST_IN_RIICHI), 0).dora).toEqual({ dora: 1, red: 1, ura: 1 });
  });
});

describe("part 3: the score in the result", () => {
  it("is there for a tsumo", () => {
    // riichi, tsumo, 1 dora and 1 ura
    const state = eastHolding("123m 456p 789s NNN 55s", undefined, EAST_IN_RIICHI);
    const { result } = applyAction(state, TSUMO);
    expect(result).toMatchObject({ type: "tsumo", winner: 0, score: { han: 4, fu: 40, base: 2000 } });
    expect(result).toEqual({ type: "tsumo", winner: 0, score: bestScore(winOf(state, 0)) });
  });

  // East throws a 4m. South (haku) and North (tanyao and pinfu) can both win.
  const doubleRon = () =>
    applyAction(eastHolding("123m 456p 789s EEE C 4m", ["23m 456p 789s PPP 55s", QUIET, "23m 456p 678p 678s 55s"]), discard("4m"));

  it("is there for a ron, one for each winner", () => {
    const state = [RON, RON].reduce(applyAction, doubleRon());
    expect(state.result).toMatchObject({
      type: "ron", winners: [1, 3], from: 0, tile: "4m",
      scores: [{ han: 2, fu: 40 }, { han: 3, fu: 30 }], // both have a 2m, which is dora
    });
  });

  it("only has the players who said ron", () => {
    const state = [PASS, RON].reduce(applyAction, doubleRon());
    expect(state.result).toMatchObject({ winners: [3], scores: [{ han: 3, fu: 30 }] });
  });

  it("uses the kan tile when a kan is robbed", () => {
    const melds: Meld[][] = [[{ type: "pon", called: "4m", consumed: ["4m", "4m"], from: 3 }], [], [], []];
    const start = eastHolding("456p 789s EE 9m 4m C", [QUIET, "23m 456p 789s NNN 55s", QUIET], { melds });
    const state = [{ type: "addedKan", tile: "4m" } as Action, RON].reduce(applyAction, start);
    // chankan and 1 dora
    expect(state.result).toMatchObject({ winners: [2], tile: "4m", scores: [{ han: 2, fu: 40 }] });
  });
});
