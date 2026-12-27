// Spec for src/rules.ts. Your job: make these pass, one group at a time.
//
// Every table can choose which yaku count and how many han they're worth. The
// table of yaku is already in rules.ts, with Mahjong Soul's normal values in
// STANDARD_RULES. What's missing is the code that uses it:
//
//   applyRules(yaku: Yaku[], rules: YakuRules, open: boolean): Yaku[]
//       Goes through the yaku that your checks found, and gives back what they are
//       worth at this table, in the same order:
//
//       - The han comes from the rules: `open` if the hand is open, else `closed`.
//         The han that was in the list doesn't matter any more.
//       - A yaku that is off, or worth 0, is left out.
//       - But if a yaku that gets left out has a fallback in FALLBACKS, the hand
//         gets that one instead, if the rules allow it. (Without ryanpeikou, the
//         hand still has iipeikou.)
//
// Then two changes to what you already have:
//
//   yakumanOf (in src/yakuman.ts)
//       The special waits get their own names, so that they can be switched off on
//       their own: suuankouTanki, kokushi13 and junseiChuuren. See yakuman.test.ts.
//
//   winReadings(win: Win, rules: YakuRules = STANDARD_RULES)
//       Uses applyRules on all the yaku. A yakuman that is off doesn't count as a
//       yakuman, so the hand gets its normal yaku back.
//       For that, sanankou has to be there with 3 OR MORE concealed triplets, and
//       sankantsu with 3 or more kans.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { applyRules, STANDARD_RULES, type YakuRules } from "./rules.js";
import type { Tile } from "./tiles.js";
import { winReadings, type Win, type Yaku, type YakuName } from "./yaku.js";

const pon = (tile: Tile): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from: 1 });

// The standard rules with some yaku switched off.
function without(...names: YakuName[]): YakuRules {
  const rules = { ...STANDARD_RULES };
  for (const name of names) rules[name] = { ...rules[name], on: false };
  return rules;
}

// The last tile written is the winning tile. You are North, in the South round.
function readings(rules: YakuRules | undefined, how: "ron" | "tsumo", handText: string, ...melds: Meld[]) {
  const hand = parseHand(handText);
  const win: Win = { hand, melds, seatWind: "N", roundWind: "S", winningTile: hand.at(-1)!, tsumo: how === "tsumo" };
  return winReadings(win, rules).map((reading) =>
    Object.fromEntries(reading.yaku.map(({ name, han }) => [name, han])));
}

describe("applyRules", () => {
  const found: Yaku[] = [{ name: "tanyao", han: 1 }, { name: "sanshoku", han: 2 }];

  it("changes nothing for a closed hand with the standard rules", () => {
    expect(applyRules(found, STANDARD_RULES, false)).toEqual(found);
  });

  it("takes the han from the rules", () => {
    const rules: YakuRules = { ...STANDARD_RULES, tanyao: { on: true, closed: 4, open: 3 } };
    expect(applyRules(found, rules, false)).toEqual([{ name: "tanyao", han: 4 }, { name: "sanshoku", han: 2 }]);
    expect(applyRules(found, rules, true)).toEqual([{ name: "tanyao", han: 3 }, { name: "sanshoku", han: 1 }]);
  });

  it("leaves out a yaku that is off", () => {
    expect(applyRules(found, without("tanyao"), false)).toEqual([{ name: "sanshoku", han: 2 }]);
  });

  it("leaves out a yaku that is worth 0 for this hand", () => {
    const closedTanyao: YakuRules = { ...STANDARD_RULES, tanyao: { on: true, closed: 1, open: 0 } };
    expect(applyRules(found, closedTanyao, true)).toEqual([{ name: "sanshoku", han: 1 }]);
    expect(applyRules(found, closedTanyao, false)).toEqual(found);
  });

  it("uses the fallback when a yaku is off", () => {
    expect(applyRules([{ name: "ryanpeikou", han: 3 }], without("ryanpeikou"), false)).toEqual([{ name: "iipeikou", han: 1 }]);
    expect(applyRules([{ name: "chinitsu", han: 5 }], without("chinitsu"), true)).toEqual([{ name: "honitsu", han: 2 }]);
  });

  it("leaves it out if the fallback is off as well", () => {
    expect(applyRules([{ name: "ryanpeikou", han: 3 }], without("ryanpeikou", "iipeikou"), false)).toEqual([]);
  });

  it("does not change the list it is given", () => {
    const list: Yaku[] = [{ name: "ryanpeikou", han: 3 }];
    applyRules(list, without("ryanpeikou"), false);
    expect(list).toEqual([{ name: "ryanpeikou", han: 3 }]);
  });
});

describe("winReadings with rules", () => {
  it("uses the standard rules if you don't give any", () => {
    expect(readings(undefined, "ron", "678m 456p 345m 88s 234s")).toEqual([{ tanyao: 1, pinfu: 1 }]);
  });

  it("uses the han from the rules", () => {
    const rules: YakuRules = { ...STANDARD_RULES, pinfu: { on: true, closed: 5, open: 0 } };
    expect(readings(rules, "ron", "678m 456p 345m 88s 234s")).toEqual([{ tanyao: 1, pinfu: 5 }]);
  });

  it("knows if the hand is open", () => {
    const rules: YakuRules = { ...STANDARD_RULES, chun: { on: true, closed: 1, open: 7 } };
    expect(readings(rules, "ron", "234m 456p 789s 55p", pon("C"))).toEqual([{ chun: 7 }]);
  });

  it("can switch off chiitoitsu", () => {
    expect(readings(without("chiitoitsu"), "ron", "1133m 5577p 99s EENN")).toEqual([{}]);
  });

  it("falls back from a double yakuman to the single one", () => {
    expect(readings(without("suuankouTanki"), "ron", "222p 555s 999m 777m EE")).toEqual([{ suuankou: 13 }]);
    expect(readings(without("kokushi13"), "ron", "19m 19p 19s ESWNPFC C")).toEqual([{ kokushi: 13 }]);
    expect(readings(without("daisangen", "suuankouTanki", "suuankou"), "tsumo", "PPP FFF 234m CCC 99m")).toEqual([
      { haku: 1, hatsu: 1, chun: 1, sanankou: 2, honitsu: 3, tsumo: 1 },
    ]);
  });

  it("gives a hand its normal yaku back if its yakuman is off", () => {
    expect(readings(without("suuankouTanki", "suuankou"), "ron", "222p 555s 999m 777m EE")).toEqual([{ toitoi: 2, sanankou: 2 }]);
  });

  it("counts sankantsu for four kans if suukantsu is off", () => {
    const kan = (tile: Tile): Meld => ({ type: "openKan", called: tile, consumed: [tile, tile, tile], from: 1 });
    expect(readings(without("suukantsu"), "ron", "55p", kan("2m"), kan("4s"), kan("E"), kan("9p"))).toEqual([{ toitoi: 2, sankantsu: 2 }]);
  });
});
