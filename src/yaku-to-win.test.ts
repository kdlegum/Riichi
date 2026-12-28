// Spec for needing a yaku to win, in src/round.ts. Your job: make these pass.
//
// Until now any complete hand could win. From here on, a hand also needs a yaku.
//
// Part 1: riichi is a yaku (src/yaku.ts and src/rules.ts)
//
//   Riichi doesn't depend on the tiles, so tileYaku and setYaku can't see it. Win gets a
//   new optional field for yaku like that:
//
//     roundYaku?: Yaku[]     yaku from what happened in the round, not from the tiles
//
//   winReadings adds them to the normal yaku of every reading (seven pairs too).
//   STANDARD_RULES gets riichi: 1 han, closed hands only.
//
// Part 2: from a round to a Win (src/round.ts)
//
//   New in RoundState:
//     rules:     YakuRules     startRound(seed, rules = STANDARD_RULES) stores them here
//     roundWind: Tile          always "E" for now
//
//   winOf(state: RoundState, seat: number): Win
//     The Win this seat would have right now.
//     On your own turn that's a tsumo: the winning tile is the last one in your hand.
//     Otherwise it's a ron on the tile on offer. That tile isn't in your hand yet, but a
//     Win needs it there, as the last tile.
//     Seat 0 is East, seat 1 South, seat 2 West, seat 3 North.
//     If the seat is in riichi, roundYaku has riichi in it.
//
// Part 3: you need a yaku (src/round.ts)
//
//   Everywhere the round checks if somebody can win, their Win now needs a bestScore.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { bestScore } from "./points.js";
import { applyAction, legalActions, startRound, winOf, type Action, type RoundState } from "./round.js";
import { STANDARD_RULES, type YakuRules } from "./rules.js";
import type { Tile } from "./tiles.js";
import { winReadings, type Win } from "./yaku.js";

const SEED = 2026;
const RON: Action = { type: "ron" };
const TSUMO: Action = { type: "tsumo" };
const discard = (tile: Tile): Action => ({ type: "discard", tile });
const pon = (tile: Tile, from: number): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from });

const QUIET = "1199m 1199p 19s SWP"; // does nothing with the tiles thrown here
const NO_TANYAO: YakuRules = { ...STANDARD_RULES, tanyao: { on: false, closed: 1, open: 1 } };

/** East has these tiles and has to discard, or can win. */
function eastHolding(hand: string, others: string[] = [QUIET, QUIET, QUIET], changes: Partial<RoundState> = {}): RoundState {
  return { ...startRound(SEED), hands: [hand, ...others].map(parseHand), phase: "discard", ...changes };
}

/** East throws this tile, and West has this hand. */
function throwsToWest(tile: Tile, west: string, changes: Partial<RoundState> = {}): RoundState {
  const start = eastHolding("123m 456p 789s EEE C", [QUIET, west, QUIET], { discards: [[], [], ["9m"], []], ...changes });
  return applyAction({ ...start, hands: start.hands.with(0, [...start.hands[0]!, tile]) }, discard(tile));
}

describe("part 1: riichi is a yaku", () => {
  const makeWin = (handText: string, changes: Partial<Win> = {}): Win => {
    const hand = parseHand(handText);
    return { hand, melds: [], seatWind: "N", roundWind: "S", winningTile: hand.at(-1)!, tsumo: false, ...changes };
  };
  const riichi: Partial<Win> = { roundYaku: [{ name: "riichi", han: 1 }] };
  const NOTHING = "123m 456p 789s EE 24s 3s"; // complete, but no yaku

  it("is in the rules, for closed hands only", () => {
    expect(STANDARD_RULES.riichi).toEqual({ on: true, closed: 1, open: 0 });
  });

  it("gives a hand without a yaku something to win with", () => {
    expect(bestScore(makeWin(NOTHING))).toBeNull();
    expect(bestScore(makeWin(NOTHING, riichi))).toMatchObject({ han: 1, fu: 40 });
  });

  it("comes on top of the other yaku", () => {
    expect(bestScore(makeWin("678m 456p 345m 88s 234s", riichi))).toMatchObject({ han: 3 });
  });

  it("counts for seven pairs", () => {
    expect(bestScore(makeWin("1133m 5577p 99s EENN", riichi))).toMatchObject({ han: 3, fu: 25 });
  });

  it("does not count next to a yakuman", () => {
    const readings = winReadings(makeWin("222p 555s 999m 777m EE", riichi));
    expect(readings.map((reading) => reading.yaku.map((yaku) => yaku.name))).toEqual([["suuankouTanki"]]);
  });

  it("is worth what the rules say", () => {
    const rules: YakuRules = { ...STANDARD_RULES, riichi: { on: true, closed: 2, open: 0 } };
    expect(bestScore(makeWin(NOTHING, riichi), rules)).toMatchObject({ han: 2 });
  });
});

describe("part 2: startRound", () => {
  it("uses the standard rules, unless you give it others", () => {
    expect(startRound(SEED).rules).toEqual(STANDARD_RULES);
    expect(startRound(SEED, NO_TANYAO).rules).toEqual(NO_TANYAO);
  });

  it("starts in the East round", () => {
    expect(startRound(SEED).roundWind).toBe("E");
  });
});

describe("part 2: winOf", () => {
  const WAITS_4M = "23m 456p 789s PPP 55s";

  it("is a tsumo on your own turn, with the last tile in your hand", () => {
    const state = eastHolding("123m 456p 789s EEE 55s");
    expect(winOf(state, 0)).toMatchObject({
      hand: state.hands[0], melds: [], tsumo: true, winningTile: "5s", seatWind: "E", roundWind: "E",
    });
  });

  it("is a ron on somebody else's tile, which goes at the end of the hand", () => {
    const state = throwsToWest("4m", WAITS_4M);
    expect(winOf(state, 2)).toMatchObject({
      hand: [...parseHand(WAITS_4M), "4m"], tsumo: false, winningTile: "4m", seatWind: "W", roundWind: "E",
    });
  });

  it("doesn't change the hand in the round", () => {
    const state = throwsToWest("4m", WAITS_4M);
    winOf(state, 2);
    expect(state.hands[2]).toEqual(parseHand(WAITS_4M));
  });

  it("keeps a red five red", () => {
    expect(winOf(throwsToWest("5mr", "34m 456p 789s PPP 55s"), 2).winningTile).toBe("5mr");
  });

  it("knows every seat's wind", () => {
    const state = throwsToWest("4m", WAITS_4M);
    expect([0, 1, 2, 3].map((seat) => winOf(state, seat).seatWind)).toEqual(["E", "S", "W", "N"]);
  });

  it("uses the round wind and the melds of that seat", () => {
    const melds = [[], [], [pon("P", 3)], []];
    const state = throwsToWest("4m", "23m 456p 789s 55s", { melds, roundWind: "S" });
    expect(winOf(state, 2)).toMatchObject({ melds: melds[2], roundWind: "S" });
  });

  it("uses the kan tile when a kan is being robbed", () => {
    const start = eastHolding("123m 456p 789s E C", [QUIET, "123m 456p 789s PPP E", QUIET], { melds: [[pon("E", 3)], [], [], []] });
    const state = applyAction(start, { type: "addedKan", tile: "E" });
    expect(winOf(state, 2)).toMatchObject({ winningTile: "E", tsumo: false });
  });

  it("has riichi only for a seat in riichi", () => {
    const state = throwsToWest("4m", WAITS_4M, { discards: [[], ["9m"], ["9m"], []], riichi: [false, false, true, false] });
    expect(winOf(state, 2).roundYaku).toEqual([{ name: "riichi", han: 1 }]);
    expect(winOf(state, 1).roundYaku ?? []).toEqual([]);
  });
});

describe("part 3: tsumo needs a yaku", () => {
  const OPEN = "123m 456p 789s 55s";
  const withPon = (tile: Tile) => eastHolding(OPEN, undefined, { melds: [[pon(tile, 3)], [], [], []] });

  it("is always there for a closed hand, because closed tsumo is a yaku", () => {
    expect(legalActions(eastHolding("123m 456p 789s NNN 55s"))).toContainEqual(TSUMO);
  });

  it("is not there for an open hand without a yaku", () => {
    expect(legalActions(withPon("N"))).not.toContainEqual(TSUMO);
    expect(() => applyAction(withPon("N"), TSUMO)).toThrow();
  });

  it("is there for an open hand with a yaku", () => {
    expect(legalActions(withPon("C"))).toContainEqual(TSUMO);
    expect(applyAction(withPon("C"), TSUMO).result).toMatchObject({ type: "tsumo", winner: 0 });
  });
});

describe("part 3: ron needs a yaku", () => {
  const NO_YAKU = "23m 456p 789s NNN 55s"; // complete with a 1m or a 4m

  it("doesn't ask a player without a yaku", () => {
    expect(throwsToWest("4m", NO_YAKU).phase).toBe("draw");
  });

  it("asks a player who is in riichi", () => {
    const state = throwsToWest("4m", NO_YAKU, { riichi: [false, false, true, false] });
    expect(state.phase).toBe("ron");
    expect(state.callers).toEqual([2]);
    expect(applyAction(state, RON).result).toMatchObject({ type: "ron", winners: [2], from: 0, tile: "4m" });
  });

  it("looks at the seat wind of the player who wins", () => {
    // W is a yaku for West. N isn't.
    expect(throwsToWest("4m", "23m 456p 789s WWW 55s").phase).toBe("ron");
  });

  it("can depend on the tile", () => {
    // Waits for 1m and 4m, but only the 4m makes tanyao.
    const melds = [[], [], [pon("6s", 1)], []];
    const west = "23m 456p 678p 55s";
    expect(throwsToWest("4m", west, { melds }).phase).toBe("ron");
    expect(throwsToWest("1m", west, { melds }).phase).not.toBe("ron");
  });

  it("uses the rules of the round", () => {
    const melds = [[], [], [pon("6s", 1)], []];
    expect(throwsToWest("4m", "23m 456p 678p 55s", { melds, rules: NO_TANYAO }).phase).toBe("draw");
  });

  it("goes for robbing a kan too", () => {
    // With the yaku for robbing a kan (chankan) switched off, you need another one.
    const rules: YakuRules = { ...STANDARD_RULES, chankan: { on: false, closed: 1, open: 1 } };
    const start = (west: string) =>
      eastHolding("123m 456p 789s 4m C", [QUIET, west, QUIET], { rules, melds: [[pon("4m", 3)], [], [], []] });
    const kan: Action = { type: "addedKan", tile: "4m" };
    expect(applyAction(start("23m 456p 789s PPP 55s"), kan).phase).toBe("ron");
    expect(applyAction(start(NO_YAKU), kan).phase).toBe("drawAfterKan");
  });
});
