// Spec for the game around the rounds, in a new file: src/game.ts. Your job: make these pass.
//
//   type GameState = {
//     seed: number;       a new number for every round, so that every round has its own wall
//     dealer: number;     the PLAYER who is the dealer now
//     scores: number[];   the points of each PLAYER
//     round: RoundState;  the round that is being played
//     over: boolean;
//   }
//
// Players and seats are two different things. A player is the same person for the whole game:
// player 0 is the dealer of the first round, then player 1, and so on. A seat only says who
// you are in this round: seat 0 is the dealer, seat 1 is South... Everything inside `round`
// goes by seat. `dealer` and `scores` in GameState go by player.
//
//   playerAt(dealer: number, seat: number): number
//   startGame(seed: number, rules?: YakuRules, table?: TableRules): GameState
//   nextRound(game: GameState): GameState
//
// nextRound gets a game whose round is over. It pays everybody, and starts the next round.
// (When does the game end? That's in game-end.test.ts.)
//
//   The dealer stays if they won, if they were tenpai when the wall ran out (with or without a
//   nagashi mangan), or if it was one of the four early draws. Otherwise the next player deals.
//   The honba goes up by one if the dealer stays, and after every draw. Otherwise it's back to 0.
//   The sticks stay on the table after a draw. After a win they are gone: the winner has them.
//   The round wind goes from E to S, and from S to W, when player 0 becomes the dealer again.
import { describe, expect, it } from "vitest";
import { nextRound, playerAt, startGame, type GameState } from "./game.js";
import type { Score } from "./points.js";
import { startRound, type RoundResult, type RoundState } from "./round.js";
import { STANDARD_RULES, STANDARD_TABLE } from "./rules.js";

const SEED = 2026;

const worth = (base: number): Score => ({ reading: { split: null, yaku: [{ name: "riichi", han: 1 }], yakuman: false }, han: 4, fu: 30, base });
const tsumo = (winner: number, base = 1920): RoundResult => ({ type: "tsumo", winner, score: worth(base) });
const ron = (from: number, ...winners: number[]): RoundResult => ({ type: "ron", from, tile: "5p", winners, scores: winners.map(() => worth(1920)) });
const wallRanOut = (tenpai: boolean[], nagashiMangan: number[] = []): RoundResult => ({ type: "exhaustiveDraw", tenpai, nagashiMangan });
const EARLY_DRAW: RoundResult = { type: "abortiveDraw", reason: "fourWindDraw" };
const NOBODY = [false, false, false, false];

/** A game where this player is the dealer, and the round has just ended like this. */
function ended(dealer: number, result: RoundResult, changes: Partial<RoundState> = {}): GameState {
  const game = startGame(SEED);
  return { ...game, dealer, round: { ...game.round, phase: "over", result, ...changes } };
}

describe("part 1: playerAt", () => {
  it("says which player sits in a seat", () => {
    expect([0, 1, 2, 3].map((seat) => playerAt(0, seat))).toEqual([0, 1, 2, 3]);
    expect([0, 1, 2, 3].map((seat) => playerAt(1, seat))).toEqual([1, 2, 3, 0]);
    expect([0, 1, 2, 3].map((seat) => playerAt(3, seat))).toEqual([3, 0, 1, 2]);
  });
});

describe("part 1: startGame", () => {
  it("starts the first round", () => {
    const game = startGame(SEED);
    expect(game).toMatchObject({ dealer: 0, scores: [25000, 25000, 25000, 25000], over: false });
    expect(game.round).toEqual(startRound(SEED));
  });

  it("uses the rules of the table", () => {
    const rules = { ...STANDARD_RULES, tanyao: { on: false, closed: 1, open: 1 } };
    const table = { ...STANDARD_TABLE, startingPoints: 30000 };
    const game = startGame(SEED, rules, table);
    expect(game.scores).toEqual([30000, 30000, 30000, 30000]);
    expect(game.round).toMatchObject({ rules, table });
  });
});

describe("part 2: the dealer", () => {
  it("stays after winning", () => {
    expect(nextRound(ended(0, tsumo(0))).dealer).toBe(0);
    expect(nextRound(ended(2, ron(3, 0))).dealer).toBe(2);
    expect(nextRound(ended(2, ron(3, 0, 1))).dealer).toBe(2); // a double ron with the dealer
  });

  it("changes after somebody else wins", () => {
    expect(nextRound(ended(0, tsumo(3))).dealer).toBe(1);
    expect(nextRound(ended(2, ron(0, 1, 2))).dealer).toBe(3);
    expect(nextRound(ended(3, tsumo(1))).dealer).toBe(0);
  });

  it("stays at the end of the wall only if they are tenpai", () => {
    expect(nextRound(ended(1, wallRanOut([true, false, false, false]))).dealer).toBe(1);
    expect(nextRound(ended(1, wallRanOut([false, true, true, true]))).dealer).toBe(2);
  });

  it("isn't decided by nagashi mangan", () => {
    expect(nextRound(ended(1, wallRanOut(NOBODY, [0]))).dealer).toBe(2);
    expect(nextRound(ended(1, wallRanOut([true, false, false, false], [2]))).dealer).toBe(1);
  });

  it("stays after an early draw", () => {
    expect(nextRound(ended(2, EARLY_DRAW)).dealer).toBe(2);
  });
});

describe("part 2: honba and sticks", () => {
  const before = { honba: 2, riichiSticks: 3 };

  it("go up and stay when the wall ran out", () => {
    expect(nextRound(ended(0, wallRanOut([true, false, false, false]), before)).round).toMatchObject({ honba: 3, riichiSticks: 3 });
    expect(nextRound(ended(0, wallRanOut(NOBODY), before)).round).toMatchObject({ honba: 3, riichiSticks: 3 }); // also with a new dealer
    expect(nextRound(ended(0, EARLY_DRAW, before)).round).toMatchObject({ honba: 3, riichiSticks: 3 });
  });

  it("after a win of the dealer: one more honba, no sticks", () => {
    expect(nextRound(ended(0, tsumo(0), before)).round).toMatchObject({ honba: 3, riichiSticks: 0 });
  });

  it("are both gone after somebody else wins", () => {
    expect(nextRound(ended(0, tsumo(1), before)).round).toMatchObject({ honba: 0, riichiSticks: 0 });
  });
});

describe("part 2: the round wind", () => {
  it("changes when player 0 becomes the dealer again", () => {
    expect(nextRound(ended(2, tsumo(1))).round.roundWind).toBe("E");
    expect(nextRound(ended(3, tsumo(1))).round.roundWind).toBe("S");
    expect(nextRound(ended(3, wallRanOut(NOBODY), { roundWind: "S" })).round.roundWind).toBe("W");
  });

  it("stays while the last dealer stays", () => {
    expect(nextRound(ended(3, tsumo(0))).round.roundWind).toBe("E");
  });
});

describe("part 2: the points", () => {
  it("go to the right players", () => {
    // Player 2 is the dealer, so seat 1 is player 3. They win 7900, and the dealer pays 3900.
    const game = nextRound(ended(2, tsumo(1)));
    expect(game.scores).toEqual([23000, 23000, 21100, 32900]);
  });

  it("are in the new round by seat", () => {
    // Now player 3 is the dealer, in seat 0.
    expect(nextRound(ended(2, tsumo(1))).round.scores).toEqual([32900, 23000, 23000, 21100]);
  });

  it("remember the sticks that were paid in the round", () => {
    // Player 1 is the dealer. South (player 2) paid 1000 for riichi, and then nobody won.
    const game = nextRound(ended(1, wallRanOut([true, true, true, true]), { scores: [25000, 24000, 25000, 25000], riichiSticks: 1 }));
    expect(game.scores).toEqual([25000, 25000, 24000, 25000]);
    expect(game.round.scores).toEqual([25000, 24000, 25000, 25000]);
  });
});

describe("part 2: the new round", () => {
  it("starts from the beginning, with a new wall", () => {
    const first = ended(0, tsumo(1));
    const { round, over } = nextRound(first);
    expect(over).toBe(false);
    expect(round).toMatchObject({ phase: "draw", turn: 0, result: null });
    expect(round.liveWall).not.toEqual(first.round.liveWall);
  });

  it("has a different wall every time, but the same one for the same game", () => {
    const second = nextRound(ended(0, EARLY_DRAW));
    const third = nextRound({ ...second, round: { ...second.round, phase: "over", result: EARLY_DRAW } });
    expect(third.round.liveWall).not.toEqual(second.round.liveWall);
    expect(nextRound(ended(0, EARLY_DRAW))).toEqual(second);
  });

  it("keeps the rules", () => {
    const rules = { ...STANDARD_RULES, tanyao: { on: false, closed: 1, open: 1 } };
    const table = { ...STANDARD_TABLE, honbaValue: 1500 };
    const game = startGame(SEED, rules, table);
    const next = nextRound({ ...game, round: { ...game.round, phase: "over", result: EARLY_DRAW } });
    expect(next.round).toMatchObject({ rules, table });
  });
});
