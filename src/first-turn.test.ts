// Spec for winning on the first turn. Your job: make these pass.
//
//   tenhou    yakuman   the dealer wins with the 14 tiles they start with
//   chiihou   yakuman   anybody else wins with the very first tile they draw
//   renhou    6 han     you ron before you've had your first turn (人和)
//
// All three are for closed hands only, and they're over for everybody as soon as anyone
// makes a call or a kan (your own closed kan counts too). It's the same "first turn" as for
// double riichi: nobody has a meld, and your own pond is empty.
//
// Part 1: yakuman from the round (src/yaku.ts, src/yakuman.ts and src/rules.ts)
//
//   tenhou and chiihou are yakuman, so they can't go in roundYaku with the normal yaku.
//   Win gets a second optional field for them:
//
//     roundYakuman?: Yaku[]
//
//   They're added to the other yakuman of every reading, so they stack: tenhou with
//   daisangen is two yakuman. Like any yakuman, they replace the normal yaku.
//
//   In STANDARD_RULES, tenhou and chiihou are on, with 13 han. renhou is one of the extra
//   yaku, so it's switched off, with 6 han.
//
// Part 2: winOf (src/round.ts)
//
//   winOf fills in roundYakuman, and adds renhou to roundYaku. renhou is a normal yaku: it
//   comes on top of the others.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { bestScore } from "./points.js";
import { applyAction, startRound, winOf, type Action, type RoundState } from "./round.js";
import { STANDARD_RULES, type YakuRules } from "./rules.js";
import type { Tile } from "./tiles.js";
import type { Win } from "./yaku.js";

const SEED = 2026;
const DRAW: Action = { type: "draw" };
const discard = (tile: Tile): Action => ({ type: "discard", tile });
const pon = (tile: Tile, from: number): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from });

const QUIET = "2299p 2299s SWNPF"; // does nothing with the tiles thrown here
const WITH_RENHOU: YakuRules = { ...STANDARD_RULES, renhou: { on: true, closed: 6, open: 0 } };

/** Plays these actions one after the other. */
function play(state: RoundState, ...actions: Action[]): RoundState {
  return actions.reduce(applyAction, state);
}

/** East has these tiles and has to discard. After that the players draw the tiles in `draws`. */
function eastHolding(hand: string, others: [string, string, string] = [QUIET, QUIET, QUIET], draws: Tile[] = [], changes: Partial<RoundState> = {}): RoundState {
  const start = startRound(SEED);
  return {
    ...start,
    hands: [hand, ...others].map(parseHand),
    liveWall: [...draws, ...start.liveWall.slice(draws.length)],
    phase: "discard",
    ...changes,
  };
}

const names = (score: ReturnType<typeof bestScore>) => (score === null ? [] : score.reading.yaku.map((yaku) => yaku.name).sort());

/** The names of the yaku this seat would win with right now. */
const yakuNames = (state: RoundState, seat: number) => names(bestScore(winOf(state, seat), state.rules));

describe("part 1: yakuman from the round", () => {
  const makeWin = (handText: string, changes: Partial<Win> = {}): Win => {
    const hand = parseHand(handText);
    return { hand, melds: [], seatWind: "E", roundWind: "E", winningTile: hand.at(-1)!, tsumo: true, ...changes };
  };
  const TENHOU: Partial<Win> = { roundYakuman: [{ name: "tenhou", han: 13 }] };

  it("is in the rules", () => {
    expect(STANDARD_RULES.tenhou).toEqual({ on: true, closed: 13, open: 0 });
    expect(STANDARD_RULES.chiihou).toEqual({ on: true, closed: 13, open: 0 });
    expect(STANDARD_RULES.renhou).toEqual({ on: false, closed: 6, open: 0 });
  });

  it("replaces the normal yaku", () => {
    const score = bestScore(makeWin("678m 456p 345m 88s 234s", TENHOU));
    expect(names(score)).toEqual(["tenhou"]);
    expect(score).toMatchObject({ han: 13, base: 8000 });
  });

  it("counts for seven pairs", () => {
    expect(names(bestScore(makeWin("1133m 5577p 99s EENN", TENHOU)))).toEqual(["tenhou"]);
  });

  it("stacks with other yakuman", () => {
    const score = bestScore(makeWin("PPP FFF CCC 23m 55s 4m", TENHOU));
    expect(names(score)).toEqual(["daisangen", "tenhou"]);
    expect(score).toMatchObject({ han: 26, base: 16000 });
  });

  it("stacks with thirteen orphans", () => {
    expect(names(bestScore(makeWin("19m 19p 19s ESWNPFC C", TENHOU)))).toEqual(["kokushi13", "tenhou"]);
  });

  it("leaves the normal yaku if the rules switch it off", () => {
    const rules: YakuRules = { ...STANDARD_RULES, tenhou: { on: false, closed: 13, open: 0 } };
    expect(names(bestScore(makeWin("678m 456p 345m 88s 234s", TENHOU), rules))).toEqual(["pinfu", "tanyao", "tsumo"]);
  });
});

describe("part 2: tenhou", () => {
  const COMPLETE = "123m 456p 789s NNN 55s";

  it("is for the dealer's first tiles", () => {
    const state = eastHolding(COMPLETE);
    expect(yakuNames(state, 0)).toEqual(["tenhou"]);
    expect(play(state, { type: "tsumo" }).result).toEqual({ type: "tsumo", winner: 0 });
  });

  it("is not for later turns", () => {
    expect(yakuNames(eastHolding(COMPLETE, undefined, [], { discards: [["9m"], [], [], []] }), 0)).toEqual(["tsumo"]);
  });

  it("is not possible after your own closed kan", () => {
    const melds: Meld[][] = [[{ type: "closedKan", consumed: ["9m", "9m", "9m", "9m"] }], [], [], []];
    expect(yakuNames(eastHolding("456p 789s NNN 55s", undefined, [], { melds }), 0)).toEqual(["tsumo"]);
  });
});

describe("part 2: chiihou", () => {
  const WAITS_5S = "123m 456p 789s WWW 5s";
  const start = (draws: Tile[], others: [string, string, string]) => eastHolding("123m 456p 789s EEE F 9m", others, draws);

  it("is for a tsumo with your first tile", () => {
    const state = play(start(["5s"], [WAITS_5S, QUIET, QUIET]), discard("F"), DRAW);
    expect(yakuNames(state, 1)).toEqual(["chiihou"]);
  });

  it("is for every other player's first tile, not only South's", () => {
    const state = play(start(["1m", "5s"], [QUIET, WAITS_5S.replace("WWW", "PPP"), QUIET]), discard("F"), DRAW, discard("S"), DRAW);
    expect(yakuNames(state, 2)).toEqual(["chiihou"]);
  });

  it("is not possible once somebody has made a call", () => {
    const state = play(start(["5s"], [WAITS_5S, QUIET, QUIET]), discard("F"), DRAW);
    const melds = [[], [], [], [pon("9m", 0)]];
    expect(yakuNames({ ...state, melds }, 1)).toEqual(["tsumo"]);
  });

  it("is not for a ron", () => {
    const state = play(eastHolding("123m 456p 789s EEE 5s 9m", ["123m 456p 789s PPP 5s", QUIET, QUIET]), discard("5s"));
    expect(state.phase).toBe("ron");
    expect(yakuNames(state, 1)).toEqual(["haku"]);
  });
});

describe("part 2: renhou", () => {
  // West waits for 5s, without any other yaku.
  const start = (changes: Partial<RoundState> = {}) =>
    eastHolding("123m 456p 789s EEE 5s 9m", [QUIET, "123m 456p 789s NNN 5s", QUIET], ["5s"], { rules: WITH_RENHOU, ...changes });

  it("is for a ron before your first turn", () => {
    const state = play(start(), discard("5s"));
    expect(state.phase).toBe("ron");
    expect(yakuNames(state, 2)).toEqual(["renhou"]);
    expect(bestScore(winOf(state, 2), state.rules)).toMatchObject({ han: 6, base: 3000 });
  });

  it("works on any player's tile", () => {
    const state = play(start(), discard("9m"), DRAW, discard("5s"));
    expect(state.phase).toBe("ron");
    expect(yakuNames(state, 2)).toEqual(["renhou"]);
  });

  it("comes on top of other yaku", () => {
    const hands = ["123m 456p 789s EEE 5s 9m", QUIET, "123m 456p 789s PPP 5s", QUIET].map(parseHand);
    expect(yakuNames(play(start({ hands }), discard("5s")), 2)).toEqual(["haku", "renhou"]);
  });

  it("is not possible after your first discard", () => {
    expect(play(start({ discards: [[], [], ["9m"], []] }), discard("5s")).phase).not.toBe("ron");
  });

  it("is not possible once somebody has made a call", () => {
    expect(play(start({ melds: [[], [], [], [pon("9p", 0)]] }), discard("5s")).phase).not.toBe("ron");
  });

  it("is off in the standard rules", () => {
    expect(play(start({ rules: STANDARD_RULES }), discard("5s")).phase).not.toBe("ron");
  });

  it("is not for a tsumo", () => {
    expect(yakuNames(eastHolding("123m 456p 789s NNN 55s", undefined, [], { rules: WITH_RENHOU }), 0)).toEqual(["tenhou"]);
  });
});
