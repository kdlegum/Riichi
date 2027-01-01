// Spec for the end of the game, also in src/game.ts. Your job: make these pass.
//
// New in TableRules, with the standard values:
//   length: "east" | "south"    "south"             東風戦 or 半荘戦
//   targetPoints: number        30000               the points that somebody needs to finish
//   bust: boolean               true                does the game end if somebody is below 0?
//   uma: number[]               [15, 5, -5, -15]    for the 1st, 2nd, 3rd and 4th place
//
// Part 3: nextRound ends the game instead of starting a new round
//   Bust         Somebody is below 0 after the payments. Exactly 0 is fine.
//   Early draw   Apart from bust, the game never ends after one of the four early draws.
//   Dealer stays The game ends if this was the last round or later, and the dealer is first
//                with at least targetPoints.
//   New dealer   After the last round, the game ends if anybody has targetPoints. If not, one
//                more wind is played (西入). It ends as soon as a round finishes with a new
//                dealer and somebody at targetPoints, and at the latest when that wind is done.
//   The last round is the one where player 3 is the dealer in the last wind: E or S, see `length`.
//   With the same points, the lower player number is ahead.
//
//   When the game ends: `over` is true, `round` and `dealer` stay as they were, `scores` are the
//   final points, and the player in first place gets the sticks that are still on the table.
//
// Part 4: finalResults(game: GameState): { player: number, points: number, total: number }[]
//   From first to last place. total = how far you are from startingPoints, in thousands, plus
//   the uma of your place. 32000 points in first place: 7 + 15 = 22.
//
// Part 5: playGame(seed: number, bot: Bot): GameState, in src/play.ts
//   Plays rounds until the game is over, and gives back the finished game.
import { describe, expect, it } from "vitest";
import { finalResults, nextRound, playerAt, startGame, type GameState } from "./game.js";
import { playGame, randomBot } from "./play.js";
import { createRng } from "./rng.js";
import type { RoundResult, RoundState } from "./round.js";
import { STANDARD_RULES, STANDARD_TABLE, type TableRules } from "./rules.js";

const SEED = 2026;

// Nobody pays anything in these three, so the scores stay as they are.
const NEW_DEALER: RoundResult = { type: "exhaustiveDraw", tenpai: [false, false, false, false], nagashiMangan: [] };
const DEALER_STAYS: RoundResult = { type: "exhaustiveDraw", tenpai: [true, true, true, true], nagashiMangan: [] };
const EARLY_DRAW: RoundResult = { type: "abortiveDraw", reason: "fourKanDraw" };

/** What nextRound makes of a round that ended like this. The scores go by PLAYER. */
function after(roundWind: RoundState["roundWind"], dealer: number, scores: number[], result: RoundResult, table: Partial<TableRules> = {}, riichiSticks = 0): GameState {
  const game = startGame(SEED, STANDARD_RULES, { ...STANDARD_TABLE, ...table });
  const bySeat = [0, 1, 2, 3].map((seat) => scores[playerAt(dealer, seat)]!);
  return nextRound({ ...game, dealer, scores, round: { ...game.round, roundWind, phase: "over", result, scores: bySeat, riichiSticks } });
}

const EVEN = [25000, 25000, 25000, 25000];
const LOW = [29000, 29000, 21000, 21000]; // nobody has 30000
const PLAYER_0_LEADS = [40000, 20000, 20000, 20000];
const PLAYER_3_LEADS = [20000, 20000, 20000, 40000];

describe("part 3: bust", () => {
  const BUST = [60000, 30100, -100, 10000];

  it("ends the game at any time", () => {
    expect(after("E", 0, BUST, NEW_DEALER).over).toBe(true);
    expect(after("E", 0, BUST, DEALER_STAYS).over).toBe(true);
  });

  it("isn't for exactly 0", () => {
    expect(after("E", 0, [60000, 30000, 0, 10000], NEW_DEALER).over).toBe(false);
  });

  it("can be switched off", () => {
    expect(after("E", 0, BUST, NEW_DEALER, { bust: false }).over).toBe(false);
  });

  it("looks at the points after the payments", () => {
    // East is the only one who isn't tenpai, and pays 3000.
    const result: RoundResult = { type: "exhaustiveDraw", tenpai: [false, true, true, true], nagashiMangan: [] };
    const game = after("E", 0, [2000, 33000, 33000, 32000], result);
    expect(game).toMatchObject({ over: true, scores: [-1000, 34000, 34000, 33000] });
  });
});

describe("part 3: after the last round", () => {
  it("is over if somebody has 30000", () => {
    expect(after("S", 3, PLAYER_0_LEADS, NEW_DEALER).over).toBe(true);
    expect(after("S", 3, [30000, 25000, 25000, 20000], NEW_DEALER).over).toBe(true);
  });

  it("isn't over before that", () => {
    expect(after("E", 3, PLAYER_0_LEADS, NEW_DEALER).over).toBe(false);
    expect(after("S", 2, PLAYER_0_LEADS, NEW_DEALER).over).toBe(false);
  });

  it("is after East 4 in a short game", () => {
    expect(after("E", 3, PLAYER_0_LEADS, NEW_DEALER, { length: "east" }).over).toBe(true);
    expect(after("E", 2, PLAYER_0_LEADS, NEW_DEALER, { length: "east" }).over).toBe(false);
  });

  it("can need other points", () => {
    expect(after("S", 3, PLAYER_0_LEADS, NEW_DEALER, { targetPoints: 40100 }).over).toBe(false);
    expect(after("S", 3, EVEN, NEW_DEALER, { targetPoints: 25000 }).over).toBe(true);
  });
});

describe("part 3: one more wind", () => {
  it("is played if nobody has 30000", () => {
    const game = after("S", 3, LOW, NEW_DEALER);
    expect(game).toMatchObject({ over: false, dealer: 0 });
    expect(game.round.roundWind).toBe("W");
    expect(after("E", 3, LOW, NEW_DEALER, { length: "east" }).round.roundWind).toBe("S");
  });

  it("ends as soon as somebody has 30000", () => {
    expect(after("W", 0, LOW, NEW_DEALER).over).toBe(false);
    expect(after("W", 0, PLAYER_3_LEADS, NEW_DEALER).over).toBe(true);
    expect(after("S", 1, PLAYER_3_LEADS, NEW_DEALER, { length: "east" }).over).toBe(true);
  });

  it("is always the last one", () => {
    expect(after("W", 3, LOW, NEW_DEALER).over).toBe(true);
    expect(after("S", 3, LOW, NEW_DEALER, { length: "east" }).over).toBe(true);
  });
});

describe("part 3: the last dealer", () => {
  it("ends the game if they stay and are first with 30000", () => {
    expect(after("S", 3, PLAYER_3_LEADS, DEALER_STAYS).over).toBe(true);
    expect(after("E", 3, PLAYER_3_LEADS, DEALER_STAYS, { length: "east" }).over).toBe(true);
  });

  it("plays on if they aren't first", () => {
    expect(after("S", 3, PLAYER_0_LEADS, DEALER_STAYS).over).toBe(false);
    expect(after("S", 3, [35000, 15000, 15000, 35000], DEALER_STAYS).over).toBe(false); // player 0 is ahead
  });

  it("plays on if they have less than 30000", () => {
    expect(after("S", 3, [25000, 23000, 23000, 29000], DEALER_STAYS).over).toBe(false);
  });

  it("isn't the dealer of an earlier round", () => {
    expect(after("S", 0, PLAYER_0_LEADS, DEALER_STAYS).over).toBe(false);
    expect(after("E", 3, PLAYER_3_LEADS, DEALER_STAYS).over).toBe(false);
  });

  it("is any dealer in the extra wind", () => {
    expect(after("W", 0, PLAYER_0_LEADS, DEALER_STAYS).over).toBe(true);
    expect(after("W", 0, PLAYER_3_LEADS, DEALER_STAYS).over).toBe(false);
  });

  it("plays on after an early draw", () => {
    expect(after("S", 3, PLAYER_3_LEADS, EARLY_DRAW).over).toBe(false);
    expect(after("W", 0, PLAYER_0_LEADS, EARLY_DRAW).over).toBe(false);
  });
});

describe("part 3: when the game is over", () => {
  it("keeps the last round", () => {
    const game = after("S", 3, PLAYER_0_LEADS, NEW_DEALER);
    expect(game.dealer).toBe(3);
    expect(game.scores).toEqual(PLAYER_0_LEADS);
    expect(game.round).toMatchObject({ phase: "over", result: NEW_DEALER, roundWind: "S" });
  });

  it("gives the sticks on the table to the player in first place", () => {
    expect(after("S", 3, [20000, 39000, 20000, 19000], NEW_DEALER, {}, 2).scores).toEqual([20000, 41000, 20000, 19000]);
    expect(after("S", 3, [20000, 39000, 39000, 0], NEW_DEALER, {}, 2).scores).toEqual([20000, 41000, 39000, 0]);
  });

  it("doesn't pay the sticks twice after a win", () => {
    const score = { reading: { split: null, yaku: [{ name: "riichi" as const, han: 1 }], yakuman: false }, han: 1, fu: 30, base: 240 };
    // North is player 2 here. They win 1000 from West (player 1), and get the stick.
    const game = after("S", 3, [20000, 39000, 21000, 19000], { type: "ron", from: 2, tile: "5p", winners: [3], scores: [score] }, {}, 1);
    expect(game).toMatchObject({ over: true, scores: [20000, 38000, 23000, 19000] });
  });
});

describe("part 4: finalResults", () => {
  const finished = (scores: number[], table: Partial<TableRules> = {}): GameState => ({
    ...startGame(SEED, STANDARD_RULES, { ...STANDARD_TABLE, ...table }),
    scores,
    over: true,
  });

  it("goes from first to last place, with the uma", () => {
    expect(finalResults(finished([18000, 41000, 30000, 11000]))).toEqual([
      { player: 1, points: 41000, total: 31 },
      { player: 2, points: 30000, total: 10 },
      { player: 0, points: 18000, total: -12 },
      { player: 3, points: 11000, total: -29 },
    ]);
  });

  it("puts the lower player number first if the points are the same", () => {
    const results = finalResults(finished([20000, 30000, 20000, 30000]));
    expect(results.map(({ player }) => player)).toEqual([1, 3, 0, 2]);
  });

  it("uses the uma and the starting points of the table", () => {
    const table = { startingPoints: 30000, uma: [20, 10, -10, -20] };
    const results = finalResults(finished([50000, 35000, 25000, 10000], table));
    expect(results.map(({ total }) => total)).toEqual([40, 15, -15, -40]);
  });

  it("doesn't change the game", () => {
    const game = finished([18000, 41000, 30000, 11000]);
    finalResults(game);
    expect(game.scores).toEqual([18000, 41000, 30000, 11000]);
  });
});

describe("part 5: playGame", () => {
  it("plays a whole game", { timeout: 60_000 }, () => {
    for (const seed of [1, 2, 3]) {
      const game = playGame(seed, randomBot(createRng(seed)));
      expect(game.over).toBe(true);
      expect(game.round.phase).toBe("over");
      expect(game.scores.reduce((sum, points) => sum + points, 0)).toBe(100000); // no points get lost
    }
  });

  it("plays the same game for the same seed", { timeout: 60_000 }, () => {
    expect(playGame(1, randomBot(createRng(1)))).toEqual(playGame(1, randomBot(createRng(1))));
  });
});
