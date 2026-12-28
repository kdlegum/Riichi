// Spec for the yaku that depend on the round, in src/round.ts. Your job: make these pass.
//
// They all go in the roundYaku that winOf builds, next to riichi. Each one also needs a
// name in YakuName and a line in STANDARD_RULES.
//
// Part 1: the last tile, and kans (1 han each, open hands too)
//
//   chankan   ron on the tile of a kan
//   haitei    tsumo with the last tile of the live wall
//   houtei    ron on the very last discard, when the live wall is empty
//   rinshan   tsumo with the replacement tile after a kan
//
//   The first three can be read from the state you already have. For rinshan you need to
//   remember where the tile came from. New in RoundState:
//     rinshan: boolean      was the last drawn tile a replacement tile?
//
//   Rinshan and haitei never go together: if the last tile is a replacement tile, only
//   rinshan counts.
//
// Part 2: double riichi (2 han, closed hands only)
//
//   Riichi on your very first discard, if nobody has made a call or a kan yet (your own
//   closed kan counts as well). It comes INSTEAD of riichi. If the rules switch it off,
//   you get riichi: put that in FALLBACKS. New in RoundState:
//     doubleRiichi: boolean[]      one per seat. `riichi` is true for them as well.
//
// Part 3: ippatsu (1 han, closed hands only)
//
//   Winning within one turn of your riichi. New in RoundState:
//     ippatsu: boolean[]      one per seat: can this player still get ippatsu?
//
//   It starts when you declare riichi. It ends for you with your next discard, and it ends
//   for EVERYBODY when anyone makes a call or a kan.
//   If an added kan gets robbed, it never really happened, so robbing one still gives you
//   ippatsu. It's only over once the kan goes ahead.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { bestScore } from "./points.js";
import { applyAction, startRound, winOf, type Action, type RoundState } from "./round.js";
import { STANDARD_RULES, type YakuRules } from "./rules.js";
import type { Tile } from "./tiles.js";

const SEED = 2026;
const DRAW: Action = { type: "draw" };
const PASS: Action = { type: "pass" };
const TSUMO: Action = { type: "tsumo" };
const discard = (tile: Tile): Action => ({ type: "discard", tile });
const riichi = (tile: Tile): Action => ({ type: "riichi", tile });
const pon = (tile: Tile, from: number): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from });

const QUIET = "2299p 2299s SWNPF"; // does nothing with the tiles thrown here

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

/** East has these tiles and has to discard. After that the players draw the tiles in `draws`. */
function eastHolding(hand: string, others: [string, string, string] = [QUIET, QUIET, QUIET], draws: Tile[] = [], changes: Partial<RoundState> = {}): RoundState {
  const start = startRound(SEED);
  return deepFreeze({
    ...start,
    hands: [hand, ...others].map(parseHand),
    liveWall: [...draws, ...start.liveWall.slice(draws.length)],
    phase: "discard" as const,
    ...changes,
  });
}

/** The names of the yaku this seat would win with right now. */
function yakuNames(state: RoundState, seat: number): string[] {
  const score = bestScore(winOf(state, seat), state.rules);
  return score === null ? [] : score.reading.yaku.map((yaku) => yaku.name).sort();
}

describe("part 1: the rules", () => {
  it("has 1 han for all four, open or closed", () => {
    for (const name of ["chankan", "haitei", "houtei", "rinshan"] as const) {
      expect(STANDARD_RULES[name]).toEqual({ on: true, closed: 1, open: 1 });
    }
  });
});

describe("part 1: chankan", () => {
  const start = () =>
    eastHolding("456p 789s EE 9m 4m C", [QUIET, "23m 456p 789s NNN 55s", QUIET], [], { melds: [[pon("4m", 3)], [], [], []] });

  it("is a yaku, so you can win without any other", () => {
    const state = play(start(), { type: "addedKan", tile: "4m" });
    expect(state.phase).toBe("ron");
    expect(yakuNames(state, 2)).toEqual(["chankan"]);
  });

  it("is not there for a normal discard", () => {
    expect(play(start(), discard("4m")).phase).not.toBe("ron");
  });
});

describe("part 1: haitei and houtei", () => {
  const OPEN = { melds: [[pon("N", 3)], [], [], []] };

  it("gives haitei for a tsumo with the last tile", () => {
    const state = eastHolding("123m 456p 789s 55s", undefined, [], { ...OPEN, liveWall: [] });
    expect(yakuNames(state, 0)).toEqual(["haitei"]);
    expect(play(state, TSUMO).result).toMatchObject({ type: "tsumo", winner: 0 });
  });

  it("gives houtei for a ron on the last discard", () => {
    const state = play(eastHolding("123m 456p 789s EEE 4m C", [QUIET, "23m 456p 789s NNN 55s", QUIET], [], { discards: [[], [], ["9m"], []], liveWall: [] }), discard("4m"));
    expect(state.phase).toBe("ron");
    expect(yakuNames(state, 2)).toEqual(["houtei"]);
  });

  it("gives neither while there are still tiles left", () => {
    expect(yakuNames(eastHolding("123m 456p 789s 55s", undefined, [], { ...OPEN, liveWall: ["1m"] }), 0)).toEqual([]);
    const state = play(eastHolding("123m 456p 789s EEE 4m C", [QUIET, "23m 456p 789s PPP 55s", QUIET], [], { discards: [[], [], ["9m"], []], liveWall: ["1m"] }), discard("4m"));
    expect(yakuNames(state, 2)).toEqual(["haku"]);
  });
});

describe("part 1: rinshan", () => {
  const KAN: Action = { type: "addedKan", tile: "N" };
  // East has a pon of N, draws the replacement tile 5s and wins.
  const start = (changes: Partial<RoundState> = {}) =>
    eastHolding("123m 456p 789s 5s N", undefined, [], {
      melds: [[pon("N", 3)], [], [], []],
      deadWall: ["5s", "C", ...startRound(SEED).deadWall.slice(2)],
      ...changes,
    });

  it("starts as false", () => {
    expect(startRound(SEED).rinshan).toBe(false);
  });

  it("is a yaku for winning on the replacement tile", () => {
    const state = play(start(), KAN, DRAW);
    expect(yakuNames(state, 0)).toEqual(["rinshan"]);
    expect(play(state, TSUMO).result).toMatchObject({ type: "tsumo", winner: 0 });
  });

  it("counts instead of haitei if it's also the last tile", () => {
    const state = play(start({ liveWall: ["1m"] }), KAN, DRAW);
    expect(state.liveWall).toEqual([]);
    expect(yakuNames(state, 0)).toEqual(["rinshan"]);
  });

  it("is not for a ron on the tile thrown after a kan", () => {
    const deadWall: Tile[] = ["4m", ...startRound(SEED).deadWall.slice(1)];
    const hands = ["123m 456p 789s 5s N", QUIET, "23m 456p 789s PPP 55s", QUIET].map(parseHand);
    const state = play(start({ deadWall, hands }), KAN, DRAW, discard("4m"));
    expect(state.phase).toBe("ron");
    expect(yakuNames(state, 2)).toEqual(["haku"]);
  });

  it("is over once the next player draws", () => {
    // East throws the F they get after the kan. Then South draws a 5s and wins.
    const deadWall: Tile[] = ["F", ...startRound(SEED).deadWall.slice(1)];
    const hands = ["123m 456p 789s 5s N", "123m 456p 789s WWW 5s", QUIET, QUIET].map(parseHand);
    const state = play(start({ deadWall, hands, liveWall: ["5s", "1m", "2m", "3m"] }), KAN, DRAW, discard("F"), DRAW);
    expect(state.rinshan).toBe(false);
    expect(yakuNames(state, 1)).toEqual(["tsumo"]);
  });

  it("is not for robbing the second of two kans", () => {
    // East kans, draws the replacement tile and kans again. West robs that one.
    const deadWall: Tile[] = ["4m", ...startRound(SEED).deadWall.slice(1)];
    const hands = ["456p 789s 5s N", QUIET, "23m 456p 789s WW 55s W", QUIET].map(parseHand);
    const melds = [[pon("N", 3), pon("4m", 3)], [], [], []];
    const state = play(start({ deadWall, hands, melds }), KAN, DRAW, { type: "addedKan", tile: "4m" });
    expect(state.phase).toBe("ron");
    expect(yakuNames(state, 2)).toEqual(["chankan", "seatWind"]);
  });
});

describe("part 2: double riichi", () => {
  const READY = "123m 456p 789s NNN 5s C"; // riichi with the C, waits for 5s

  it("is in the rules", () => {
    expect(STANDARD_RULES.doubleRiichi).toEqual({ on: true, closed: 2, open: 0 });
    expect(startRound(SEED).doubleRiichi).toEqual([false, false, false, false]);
  });

  it("is for riichi on your first discard", () => {
    const state = play(eastHolding(READY), riichi("C"));
    expect(state.doubleRiichi).toEqual([true, false, false, false]);
    expect(state.riichi).toEqual([true, false, false, false]);
  });

  it("works for the other players' first turn too", () => {
    const start = eastHolding("123m 456p 789s EEE F 1m", [READY.replace(" C", ""), QUIET, QUIET], ["C"]);
    const state = play(start, discard("F"), DRAW, riichi("C"));
    expect(state.doubleRiichi).toEqual([false, true, false, false]);
  });

  it("is not for later riichi", () => {
    const state = play(eastHolding(READY, undefined, [], { discards: [["9m"], [], [], []] }), riichi("C"));
    expect(state.doubleRiichi[0]).toBe(false);
    expect(state.riichi[0]).toBe(true);
  });

  it("is not possible once somebody has made a call", () => {
    const melds = [[], [], [pon("9m", 1)], []];
    expect(play(eastHolding(READY, undefined, [], { melds }), riichi("C")).doubleRiichi[0]).toBe(false);
  });

  it("is not possible after your own closed kan", () => {
    const melds: Meld[][] = [[{ type: "closedKan", consumed: ["9m", "9m", "9m", "9m"] }], [], [], []];
    const state = play(eastHolding("456p 789s NNN 5s C", undefined, [], { melds }), riichi("C"));
    expect(state.riichi[0]).toBe(true);
    expect(state.doubleRiichi[0]).toBe(false);
  });

  it("counts instead of riichi", () => {
    const state = eastHolding("123m 456p 789s NNN 55s", undefined, [], {
      discards: [["C"], [], [], []],
      riichi: [true, false, false, false],
      doubleRiichi: [true, false, false, false],
    });
    expect(yakuNames(state, 0)).toEqual(["doubleRiichi", "tsumo"]);
  });

  it("falls back to riichi if the rules switch it off", () => {
    const rules: YakuRules = { ...STANDARD_RULES, doubleRiichi: { on: false, closed: 2, open: 0 } };
    const state = eastHolding("123m 456p 789s NNN 55s", undefined, [], {
      discards: [["C"], [], [], []],
      riichi: [true, false, false, false],
      doubleRiichi: [true, false, false, false],
      rules,
    });
    expect(yakuNames(state, 0)).toEqual(["riichi", "tsumo"]);
  });
});

describe("part 3: ippatsu", () => {
  // East declares riichi with the C and waits for 5s. It isn't East's first discard.
  const start = (draws: Tile[], others?: [string, string, string], changes: Partial<RoundState> = {}) =>
    eastHolding("123m 456p 789s NNN 5s C", others, draws, { discards: [["9m"], [], [], []], ...changes });
  const FOUR_FALSE = [false, false, false, false];

  it("is in the rules", () => {
    expect(STANDARD_RULES.ippatsu).toEqual({ on: true, closed: 1, open: 0 });
    expect(startRound(SEED).ippatsu).toEqual(FOUR_FALSE);
  });

  it("starts with your riichi, and not with a normal discard", () => {
    expect(play(start([]), riichi("C")).ippatsu).toEqual([true, false, false, false]);
    expect(play(start([]), discard("C")).ippatsu).toEqual(FOUR_FALSE);
  });

  it("counts for a ron in the first turn", () => {
    const state = play(start(["5s"]), riichi("C"), DRAW, discard("5s"));
    expect(state.phase).toBe("ron");
    expect(yakuNames(state, 0)).toEqual(["ippatsu", "riichi"]);
  });

  it("counts for a tsumo on your next draw", () => {
    const state = play(start(["1m", "1m", "1m", "5s"]), riichi("C"), DRAW, discard("1m"), DRAW, discard("1m"), DRAW, discard("1m"), DRAW);
    expect(yakuNames(state, 0)).toEqual(["ippatsu", "riichi", "tsumo"]);
  });

  it("is over with your next discard", () => {
    const state = play(start(["1m", "1m", "1m", "1m", "5s"]), riichi("C"), DRAW, discard("1m"), DRAW, discard("1m"), DRAW, discard("1m"), DRAW, discard("1m"));
    expect(state.ippatsu).toEqual(FOUR_FALSE);
    expect(yakuNames(play(state, DRAW, discard("5s")), 0)).toEqual(["riichi"]);
  });

  it("doesn't end when somebody else discards or declares riichi", () => {
    // South declares riichi right after East.
    const south = "123m 456p 789s WWW 9p";
    const state = play(start(["F"], [south, QUIET, QUIET], { discards: [["9m"], ["9m"], [], []] }), riichi("C"), DRAW, riichi("F"));
    expect(state.ippatsu).toEqual([true, true, false, false]);
  });

  it("ends when somebody calls", () => {
    const state = play(start(["1m"], [QUIET, "1199m 1199p 99s SW", QUIET]), riichi("C"), DRAW, discard("1m"), { type: "pon", consumed: ["1m", "1m"] });
    expect(state.ippatsu).toEqual(FOUR_FALSE);
    expect(state.riichi[0]).toBe(true);
  });

  it("doesn't end when somebody could call but passes", () => {
    const state = play(start(["1m"], [QUIET, "1199m 1199p 99s SW", QUIET]), riichi("C"), DRAW, discard("1m"), PASS);
    expect(state.ippatsu[0]).toBe(true);
  });

  it("ends with an open kan", () => {
    const state = play(start(["1m"], [QUIET, "111m 1199p 99s SWP", QUIET]), riichi("C"), DRAW, discard("1m"), { type: "openKan", consumed: ["1m", "1m", "1m"] });
    expect(state.ippatsu).toEqual(FOUR_FALSE);
  });

  it("ends with a closed kan", () => {
    const state = play(start(["1m"], ["111m 1199p 99s SWPF", QUIET, QUIET]), riichi("C"), DRAW, { type: "closedKan", consumed: ["1m", "1m", "1m", "1m"] });
    expect(state.phase).toBe("drawAfterKan");
    expect(state.ippatsu).toEqual(FOUR_FALSE);
  });

  it("ends with an added kan that nobody robs", () => {
    const melds = [[], [pon("1m", 3)], [], []];
    const state = play(start(["1m"], ["1199p 99s SWPF", QUIET, QUIET], { melds }), riichi("C"), DRAW, { type: "addedKan", tile: "1m" });
    expect(state.phase).toBe("drawAfterKan");
    expect(state.ippatsu).toEqual(FOUR_FALSE);
  });

  describe("when an added kan can be robbed", () => {
    const melds = [[], [pon("5s", 3)], [], []];
    const kan = () => play(start(["5s"], ["1199p 99s SWPF", QUIET, QUIET], { melds }), riichi("C"), DRAW, { type: "addedKan", tile: "5s" });

    it("goes together with chankan", () => {
      expect(kan().phase).toBe("ron");
      expect(yakuNames(kan(), 0)).toEqual(["chankan", "ippatsu", "riichi"]);
    });

    it("is over if everyone passes, because then the kan goes ahead", () => {
      expect(play(kan(), PASS).ippatsu).toEqual(FOUR_FALSE);
    });
  });
});
