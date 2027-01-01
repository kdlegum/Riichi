// Spec for the payments after a round, in a new file: src/payments.ts. Your job: make these pass.
//
//   payments(state: RoundState): number[]
//
// Takes a finished round and says how each seat's points change: [-3900, 7900, -2000, -2000].
// It changes nothing itself. Seat 0 is always the dealer.
//
// New in TableRules:  honbaValue: number     300 in STANDARD_TABLE
//
// Part 1: wins
//   tsumo   Everybody pays their part (tsumoPoints). Each of them also pays a third of
//           honbaValue for every honba.
//   ron     The player who threw the tile pays everything (ronPoints), and the whole
//           honbaValue for every honba.
//   The winner also gets all the riichi sticks on the table, 1000 each.
//   If several players win, the first one in `winners` gets the honba and the sticks. The
//   others only get their hand.
//
// Part 2: draws
//   tenpai  3000 points go from the players who said noten to the ones who said tenpai,
//           shared equally on both sides. Nothing if all four said the same.
//   流し満貫  Everybody pays you as if you won a mangan by tsumo, without honba or sticks. If
//           several players have it, each gets paid. There are no tenpai payments then.
//   The sticks stay on the table in any draw, and the four early draws cost nothing.
import { describe, expect, it } from "vitest";
import { payments } from "./payments.js";
import type { Score } from "./points.js";
import { startRound, type RoundResult, type RoundState } from "./round.js";
import { STANDARD_TABLE } from "./rules.js";

/** A score with this many base points. */
const worth = (base: number): Score => ({ reading: { split: null, yaku: [{ name: "riichi", han: 1 }], yakuman: false }, han: 4, fu: 30, base });

const after = (result: RoundResult, changes: Partial<RoundState> = {}) =>
  payments({ ...startRound(2026), phase: "over", result, ...changes }).map((points) => points + 0); // turns -0 into 0

const tsumo = (winner: number, base: number): RoundResult => ({ type: "tsumo", winner, score: worth(base) });
const ron = (from: number, ...wins: [number, number][]): RoundResult => ({
  type: "ron",
  from,
  tile: "5p",
  winners: wins.map(([winner]) => winner),
  scores: wins.map(([, base]) => worth(base)),
});
const wallRanOut = (tenpai: boolean[], nagashiMangan: number[] = []): RoundResult => ({ type: "exhaustiveDraw", tenpai, nagashiMangan });

describe("part 1: tsumo", () => {
  it("is paid by everybody, and the dealer pays more", () => {
    expect(after(tsumo(1, 1920))).toEqual([-3900, 7900, -2000, -2000]);
    expect(after(tsumo(3, 1920))).toEqual([-3900, -2000, -2000, 7900]);
  });

  it("is the same for everybody if the dealer wins", () => {
    expect(after(tsumo(0, 1920))).toEqual([11700, -3900, -3900, -3900]);
  });

  it("adds 100 from each player for every honba", () => {
    expect(after(tsumo(1, 1920), { honba: 2 })).toEqual([-4100, 8500, -2200, -2200]);
  });

  it("gives the winner the riichi sticks", () => {
    expect(after(tsumo(1, 1920), { riichiSticks: 3 })).toEqual([-3900, 10900, -2000, -2000]);
  });
});

describe("part 1: ron", () => {
  it("is paid by the player who threw the tile", () => {
    expect(after(ron(2, [1, 1920]))).toEqual([0, 7700, -7700, 0]);
    expect(after(ron(3, [0, 1920]))).toEqual([11600, 0, 0, -11600]);
  });

  it("adds 300 for every honba, and the riichi sticks", () => {
    expect(after(ron(2, [1, 1920]), { honba: 2, riichiSticks: 1 })).toEqual([0, 9300, -8300, 0]);
  });

  it("is paid to every winner", () => {
    expect(after(ron(0, [1, 1920], [2, 480], [3, 2000]))).toEqual([-17700, 7700, 2000, 8000]);
  });

  it("gives only the first winner the honba and the sticks", () => {
    // South threw it, so North comes before East.
    expect(after(ron(1, [3, 480], [0, 1920]), { honba: 1, riichiSticks: 2 })).toEqual([11600, -13900, 0, 4300]);
  });
});

describe("part 1: the honba rule", () => {
  it("is 300 in the standard rules", () => {
    expect(STANDARD_TABLE.honbaValue).toBe(300);
  });

  it("can be another number", () => {
    const table = { ...STANDARD_TABLE, honbaValue: 1500 };
    expect(after(tsumo(1, 1920), { honba: 1, table })).toEqual([-4400, 9400, -2500, -2500]);
    expect(after(ron(2, [1, 1920]), { honba: 2, table })).toEqual([0, 10700, -10700, 0]);
  });
});

describe("part 2: tenpai payments", () => {
  it("are shared between the players who said the same", () => {
    expect(after(wallRanOut([true, false, false, false]))).toEqual([3000, -1000, -1000, -1000]);
    expect(after(wallRanOut([true, false, true, false]))).toEqual([1500, -1500, 1500, -1500]);
    expect(after(wallRanOut([true, true, false, true]))).toEqual([1000, 1000, -3000, 1000]);
  });

  it("are nothing if everybody said the same", () => {
    expect(after(wallRanOut([true, true, true, true]))).toEqual([0, 0, 0, 0]);
    expect(after(wallRanOut([false, false, false, false]))).toEqual([0, 0, 0, 0]);
  });

  it("leave the honba and the sticks alone", () => {
    expect(after(wallRanOut([true, false, true, false]), { honba: 3, riichiSticks: 2 })).toEqual([1500, -1500, 1500, -1500]);
  });
});

describe("part 2: nagashi mangan", () => {
  const NOBODY = [false, false, false, false];

  it("is paid like a mangan tsumo", () => {
    expect(after(wallRanOut(NOBODY, [1]))).toEqual([-4000, 8000, -2000, -2000]);
    expect(after(wallRanOut(NOBODY, [0]))).toEqual([12000, -4000, -4000, -4000]);
  });

  it("has no honba, sticks or tenpai payments", () => {
    const result = wallRanOut([false, false, true, false], [1]);
    expect(after(result, { honba: 2, riichiSticks: 1 })).toEqual([-4000, 8000, -2000, -2000]);
  });

  it("is paid to everybody who has it", () => {
    expect(after(wallRanOut(NOBODY, [0, 1]))).toEqual([8000, 4000, -6000, -6000]);
  });
});

describe("part 2: the early draws", () => {
  it("cost nothing", () => {
    expect(after({ type: "abortiveDraw", reason: "fourKanDraw" }, { honba: 1, riichiSticks: 2 })).toEqual([0, 0, 0, 0]);
  });
});
