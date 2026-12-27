// Spec for the extra yaku that only look at the hand. Your job: make these pass, one
// group at a time.
//
//   In setYaku (src/yaku.ts):
//     sanrenkou     三連刻     2 han     three triplets in a row in one suit, like
//                                       444m 555m 666m. Pons and kans count.
//
//   In yakumanOf (src/yakuman.ts):
//     benikujaku    紅孔雀     yakuman   only 1s 5s 7s 9s and C
//     daishichisei  大七星     double    all seven honours as seven pairs. It takes the
//                                       place of tsuuiisou, so only this one is found.
//     daisharin     大車輪     yakuman   two each of 2p to 8p
//     daichikurin   大竹林     yakuman   two each of 2s to 8s
//     daisuurin     大数隣     yakuman   two each of 2m to 8m
//
// Your checks always find these, just like the other yaku. Whether they count is up to
// the rules, and STANDARD_RULES has them off. (If daishichisei is off, FALLBACKS already
// gives the hand tsuuiisou.)
//
// 22334455667788p is seven pairs and can also be split into sets in a few ways. The last
// three yaku are there in every one of those readings.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { STANDARD_RULES, type YakuRules } from "./rules.js";
import type { Tile } from "./tiles.js";
import { winReadings, type Win, type YakuName } from "./yaku.js";

const pon = (tile: Tile): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from: 1 });
const chi = (called: Tile, ...consumed: Tile[]): Meld => ({ type: "chi", called, consumed, from: 3 });
const closedKan = (tile: Tile): Meld => ({ type: "closedKan", consumed: [tile, tile, tile, tile] });

// The standard rules with some yaku switched on.
function withYaku(...names: YakuName[]): YakuRules {
  const rules = { ...STANDARD_RULES };
  for (const name of names) rules[name] = { ...rules[name], on: true };
  return rules;
}

// Every reading as { name: han }. The last tile written is the winning tile, by ron.
// You are North, in the South round.
function readings(rules: YakuRules, handText: string, ...melds: Meld[]): Record<string, number>[] {
  const hand = parseHand(handText);
  const win: Win = { hand, melds, seatWind: "N", roundWind: "S", winningTile: hand.at(-1)!, tsumo: false };
  return winReadings(win, rules).map((reading) =>
    Object.fromEntries(reading.yaku.map(({ name, han }) => [name, han])));
}

describe("sanrenkou", () => {
  const rules = withYaku("sanrenkou");

  it("is 2 han for three triplets in a row", () => {
    expect(readings(rules, "444m 555m 789p EE", pon("6m"))).toEqual([{ sanrenkou: 2 }]);
    expect(readings(rules, "444s 789p EE", pon("6s"), closedKan("5s"))).toEqual([{ sanrenkou: 2 }]);
  });

  it("works at both ends of a suit", () => {
    expect(readings(rules, "222p 456s EE", pon("1p"), pon("3p"))).toEqual([{ sanrenkou: 2 }]);
    expect(readings(rules, "888p 456s EE", pon("7p"), pon("9p"))).toEqual([{ sanrenkou: 2 }]);
  });

  it("isn't there with a gap, or across two suits", () => {
    expect(readings(rules, "444m 555m 789p EE", pon("7m"))).toEqual([{}]);
    expect(readings(rules, "888m 456s EE", pon("9m"), pon("1p"))).toEqual([{}]);
    expect(readings(rules, "888s 456p EE", pon("9s"), pon("W"))).toEqual([{}]);
  });

  it("isn't there for honours", () => {
    expect(readings(rules, "EEE 456p 55s", pon("W"), chi("3m", "2m", "4m"))).toEqual([{}]);
    expect(readings(rules, "PPP 456p 55s", pon("F"), pon("C"))).toEqual([{ daisangen: 13 }]);
    expect(readings(withYaku("sanrenkou"), "WWW 456p 55s", pon("N"), pon("P"))).toEqual([{ seatWind: 1, haku: 1 }]);
  });

  it("doesn't count with the standard rules", () => {
    expect(readings(STANDARD_RULES, "444m 555m 789p EE", pon("6m"))).toEqual([{}]);
  });
});

describe("benikujaku", () => {
  const rules = withYaku("benikujaku");

  it("is a yakuman for a hand with only 1s 5s 7s 9s and C", () => {
    expect(readings(rules, "111s 555s CC", pon("7s"), pon("9s"))).toEqual([{ benikujaku: 13 }]);
    expect(readings(rules, "111s 777s 99s", pon("5s"), pon("C"))).toEqual([{ benikujaku: 13 }]);
  });

  it("works with a red five", () => {
    expect(readings(rules, "111s 550s CC", pon("7s"), pon("9s"))).toEqual([{ benikujaku: 13 }]);
  });

  it("isn't there with any other tile", () => {
    expect(readings(rules, "111s 555s FF", pon("7s"), pon("9s"))).toEqual([{ toitoi: 2, honitsu: 2 }]);
  });

  it("gives the normal yaku with the standard rules", () => {
    expect(readings(STANDARD_RULES, "111s 555s CC", pon("7s"), pon("9s"))).toEqual([{ toitoi: 2, honitsu: 2 }]);
  });
});

describe("daishichisei", () => {
  it("is a double yakuman for all seven honours in pairs, instead of tsuuiisou", () => {
    expect(readings(withYaku("daishichisei"), "EE SS WW NN PP FF CC")).toEqual([{ daishichisei: 26 }]);
  });

  it("is tsuuiisou with the standard rules", () => {
    expect(readings(STANDARD_RULES, "EE SS WW NN PP FF CC")).toEqual([{ tsuuiisou: 13 }]);
  });

  it("isn't there for sets of honours", () => {
    expect(readings(withYaku("daishichisei"), "EEE CC", pon("S"), pon("P"), pon("N"))).toEqual([{ tsuuiisou: 13 }]);
  });
});

describe("daisharin, daichikurin and daisuurin", () => {
  const rules = withYaku("daisharin", "daichikurin", "daisuurin");

  // The hand has the same yaku in every reading.
  function inEveryReading(handText: string): Record<string, number> {
    const all = readings(rules, handText);
    expect(all.length).toBeGreaterThan(1);
    for (const reading of all) expect(reading).toEqual(all[0]);
    return all[0]!;
  }

  it("are yakuman for two each of 2 to 8 in one suit", () => {
    expect(inEveryReading("22334455667788p")).toEqual({ daisharin: 13 });
    expect(inEveryReading("22334455667788s")).toEqual({ daichikurin: 13 });
    expect(inEveryReading("22334455667788m")).toEqual({ daisuurin: 13 });
  });

  it("work with a red five", () => {
    expect(inEveryReading("22334450667788p")).toEqual({ daisharin: 13 });
  });

  it("don't work for 1 to 7 or 3 to 9", () => {
    for (const reading of readings(rules, "11223344556677p")) expect(reading).toHaveProperty("chinitsu");
    for (const reading of readings(rules, "33445566778899m")) expect(reading).toHaveProperty("chinitsu");
  });

  it("don't work for other pairs from 2 to 8", () => {
    expect(readings(rules, "22334455667p 88p 7m")).toEqual([]);
    for (const reading of readings(rules, "22223344556688p")) expect(reading).toHaveProperty("chinitsu");
  });

  it("give the normal yaku with the standard rules", () => {
    const all = readings(STANDARD_RULES, "22334455667788p");
    expect(all).toContainEqual({ chinitsu: 6, tanyao: 1, chiitoitsu: 2 });
  });
});
