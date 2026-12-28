// Spec for 切り上げ満貫 (kiriageMangan). Your job: make these pass.
//
// 4 han 30 fu and 3 han 60 fu are worth 1920 base points, just short of a mangan (2000).
// With kiriageMangan on, those two pay a mangan. Nothing else changes.
//
//   bestScore(win, rules = STANDARD_RULES, table = STANDARD_TABLE)
//
// The han and fu in the Score stay as they are: only `base` changes.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { bestScore } from "./points.js";
import { applyAction, startRound, type RoundState } from "./round.js";
import { STANDARD_RULES, STANDARD_TABLE, type TableRules } from "./rules.js";
import type { Tile } from "./tiles.js";
import type { Win } from "./yaku.js";

const KIRIAGE: TableRules = { ...STANDARD_TABLE, kiriageMangan: true };

/** A ron with this many dora. The last tile written is the winning tile. */
function makeWin(handText: string, dora: number, melds: Meld[] = []): Win {
  const hand = parseHand(handText);
  return { hand, melds, seatWind: "N", roundWind: "S", winningTile: hand.at(-1)!, tsumo: false, dora: { dora, red: 0, ura: 0 } };
}

const PINFU_TANYAO = "678m 456p 345m 88s 234s"; // 2 han 30 fu
const HAKU = "PPP 123p 88s 56s 4s"; // with the kan: 1 han 60 fu
const KAN: Meld[] = [{ type: "closedKan", consumed: ["6m", "6m", "6m", "6m"] }];
const CHIITOI = "1133m 5577p 99s EENN"; // 2 han 25 fu

describe("kiriage mangan", () => {
  it("is off in the standard rules", () => {
    expect(bestScore(makeWin(PINFU_TANYAO, 2))).toMatchObject({ han: 4, fu: 30, base: 1920 });
    expect(bestScore(makeWin(HAKU, 2, KAN))).toMatchObject({ han: 3, fu: 60, base: 1920 });
  });

  it("makes 4 han 30 fu a mangan", () => {
    expect(bestScore(makeWin(PINFU_TANYAO, 2), STANDARD_RULES, KIRIAGE)).toMatchObject({ han: 4, fu: 30, base: 2000 });
  });

  it("makes 3 han 60 fu a mangan", () => {
    expect(bestScore(makeWin(HAKU, 2, KAN), STANDARD_RULES, KIRIAGE)).toMatchObject({ han: 3, fu: 60, base: 2000 });
  });

  it("changes nothing else", () => {
    expect(bestScore(makeWin(PINFU_TANYAO, 1), STANDARD_RULES, KIRIAGE)).toMatchObject({ han: 3, fu: 30, base: 960 });
    expect(bestScore(makeWin(HAKU, 1, KAN), STANDARD_RULES, KIRIAGE)).toMatchObject({ han: 2, fu: 60, base: 960 });
    expect(bestScore(makeWin(CHIITOI, 2), STANDARD_RULES, KIRIAGE)).toMatchObject({ han: 4, fu: 25, base: 1600 });
    expect(bestScore(makeWin(PINFU_TANYAO, 4), STANDARD_RULES, KIRIAGE)).toMatchObject({ han: 6, base: 3000 });
  });

  it("counts in the round", () => {
    // West wins on the 4m with pinfu, tanyao and two dora (the 5s).
    const baseOf = (table: TableRules) => {
      const start = startRound(2026, STANDARD_RULES, table);
      const state: RoundState = {
        ...start,
        hands: ["123m 456p 789s EEE C 4m", "2299p 2299s SWNPF", "23m 456p 678p 234s 55s", "2299p 2299s SWNPF"].map(parseHand),
        discards: [["9m"], ["9m"], ["9m"], ["9m"]] as Tile[][],
        deadWall: start.deadWall.with(4, "4s"),
        phase: "discard",
      };
      const after = applyAction(applyAction(state, { type: "discard", tile: "4m" }), { type: "ron" });
      return after.result?.type === "ron" ? after.result.scores[0]!.base : null;
    };
    expect(baseOf(STANDARD_TABLE)).toBe(1920);
    expect(baseOf(KIRIAGE)).toBe(2000);
  });
});
