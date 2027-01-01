// Spec for pao (責任払い), also in src/payments.ts. Your job: make these pass.
//
// If you let somebody call the tile that shows everybody a finished daisangen or daisuushii,
// you help to pay for it:
//
//   daisangen    the winner's THIRD dragon meld was called from you
//   daisuushii   the winner's FOURTH wind meld was called from you
//
// A closed kan counts as one of those melds, but if it comes last, nobody is to blame. The
// melds are in the order they were made. An added kan keeps the place and the `from` of its pon.
//
// Who pays for that yakuman:
//   tsumo   you pay all of it: as much as a ron would cost (ronPoints). You pay all the honba.
//   ron     you and the player who threw the tile pay half each. You pay all the honba.
//           If you threw it yourself, you just pay everything.
//
// Any other yakuman in the same hand is paid in the normal way, without you helping. The han
// of each one is in score.reading.yaku: 13 is a single yakuman, 26 a double.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { payments } from "./payments.js";
import type { Score } from "./points.js";
import { startRound, type RoundResult, type RoundState } from "./round.js";
import type { Tile } from "./tiles.js";
import type { Yaku, YakuName } from "./yaku.js";

const pon = (tile: Tile, from: number): Meld => ({ type: "pon", called: tile, consumed: [tile, tile], from });
const closedKan = (tile: Tile): Meld => ({ type: "closedKan", consumed: [tile, tile, tile, tile] });

function yakuman(...names: YakuName[]): Score {
  const yaku: Yaku[] = names.map((name) => ({ name, han: name === "daisuushii" ? 26 : 13 }));
  const han = yaku.reduce((sum, { han }) => sum + han, 0);
  return { reading: { split: null, yaku, yakuman: true }, han, fu: 40, base: (han / 13) * 8000 };
}

/** The payments when `winner` wins with these melds, by ron from `from` or else by tsumo. */
function pay(winner: number, melds: Meld[], score: Score, from?: number, changes: Partial<RoundState> = {}): number[] {
  const result: RoundResult =
    from === undefined ? { type: "tsumo", winner, score } : { type: "ron", winners: [winner], from, tile: "5p", scores: [score] };
  const allMelds: Meld[][] = [[], [], [], []];
  return payments({ ...startRound(2026), phase: "over", result, melds: allMelds.with(winner, melds), ...changes }).map((points) => points + 0); // turns -0 into 0
}

// West's third dragon came from North.
const DRAGONS = [pon("P", 1), pon("F", 0), pon("C", 3)];
const WINDS = [pon("E", 1), pon("S", 1), pon("W", 0), pon("N", 3)];

describe("pao for daisangen", () => {
  it("makes one player pay the whole tsumo", () => {
    expect(pay(2, DRAGONS, yakuman("daisangen"))).toEqual([0, 0, 32000, -32000]);
  });

  it("is half each for a ron", () => {
    expect(pay(2, DRAGONS, yakuman("daisangen"), 0)).toEqual([-16000, 0, 32000, -16000]);
  });

  it("is everything if they threw the winning tile too", () => {
    expect(pay(2, DRAGONS, yakuman("daisangen"), 3)).toEqual([0, 0, 32000, -32000]);
  });

  it("is more when the dealer wins", () => {
    expect(pay(0, [pon("P", 1), pon("F", 1), pon("C", 3)], yakuman("daisangen"))).toEqual([48000, 0, 0, -48000]);
    expect(pay(0, [pon("P", 1), pon("F", 1), pon("C", 3)], yakuman("daisangen"), 2)).toEqual([48000, 0, -24000, -24000]);
  });

  it("includes all the honba, and the winner still gets the sticks", () => {
    const extras = { honba: 2, riichiSticks: 1 };
    expect(pay(2, DRAGONS, yakuman("daisangen"), undefined, extras)).toEqual([0, 0, 33600, -32600]);
    expect(pay(2, DRAGONS, yakuman("daisangen"), 0, extras)).toEqual([-16000, 0, 33600, -16600]);
  });
});

describe("pao for daisuushii", () => {
  it("is for a double yakuman", () => {
    expect(pay(2, WINDS, yakuman("daisuushii"))).toEqual([0, 0, 64000, -64000]);
    expect(pay(2, WINDS, yakuman("daisuushii"), 0)).toEqual([-32000, 0, 64000, -32000]);
  });
});

describe("with another yakuman in the same hand", () => {
  it("only counts for the one they're to blame for", () => {
    // tsumo: North pays 32000 for daisangen, and everybody pays their part of tsuuiisou.
    expect(pay(2, DRAGONS, yakuman("daisangen", "tsuuiisou"))).toEqual([-16000, -8000, 64000, -40000]);
    // ron: North pays half of daisangen. East pays the other half, and all of tsuuiisou.
    expect(pay(2, DRAGONS, yakuman("daisangen", "tsuuiisou"), 0)).toEqual([-48000, 0, 64000, -16000]);
  });
});

describe("the honba is paid once per round", () => {
  it("with two yakuman in the same hand", () => {
    const both = yakuman("daisangen", "tsuuiisou");
    expect(pay(2, DRAGONS, both, undefined, { honba: 2 })).toEqual([-16000, -8000, 64600, -40600]);
    expect(pay(2, DRAGONS, both, 0, { honba: 2 })).toEqual([-48000, 0, 64600, -16600]);
    expect(pay(2, [], yakuman("daisangen", "tsuuiisou"), 0, { honba: 2 })).toEqual([-64600, 0, 64600, 0]);
  });

  it("with two winners", () => {
    const normal: Score = { reading: { split: null, yaku: [], yakuman: false }, han: 4, fu: 30, base: 1920 };
    const doubleRon = (from: number, winners: number[], scores: Score[]) =>
      pay(2, DRAGONS, normal, undefined, { honba: 1, result: { type: "ron", from, winners, tile: "5p", scores } });
    // South won first, so East pays South the honba. West's daisangen has no honba.
    expect(doubleRon(0, [1, 2], [normal, yakuman("daisangen")])).toEqual([-24000, 8000, 32000, -16000]);
    // West won first, so North pays the honba for West's daisangen. North's own win has no honba.
    expect(doubleRon(1, [2, 3], [yakuman("daisangen"), normal])).toEqual([0, -23700, 32300, -8600]);
  });
});

describe("who is to blame", () => {
  const NORMAL_TSUMO = [-16000, -8000, 32000, -8000];

  it("is nobody if the last set was never called", () => {
    expect(pay(2, DRAGONS.slice(0, 2), yakuman("daisangen"))).toEqual(NORMAL_TSUMO); // the third is in the hand
    expect(pay(2, [pon("P", 1), pon("F", 0), closedKan("C")], yakuman("daisangen"))).toEqual(NORMAL_TSUMO);
  });

  it("counts a closed kan that came earlier", () => {
    expect(pay(2, [closedKan("P"), pon("F", 0), pon("C", 3)], yakuman("daisangen"))).toEqual([0, 0, 32000, -32000]);
  });

  it("ignores the other melds", () => {
    const melds = [pon("P", 1), pon("F", 0), pon("C", 3), pon("2s", 1)];
    expect(pay(2, melds, yakuman("daisangen"))).toEqual([0, 0, 32000, -32000]);
  });

  it("is the same player after the pon became a kan", () => {
    const addedKan: Meld = { type: "addedKan", called: "C", consumed: ["C", "C", "C"], from: 3 };
    expect(pay(2, [pon("P", 1), pon("F", 0), addedKan], yakuman("daisangen"))).toEqual([0, 0, 32000, -32000]);
  });

  it("can be the dealer", () => {
    const melds = [pon("P", 1), pon("F", 3), pon("C", 0)];
    expect(pay(2, melds, yakuman("daisangen"))).toEqual([-32000, 0, 32000, 0]);
    expect(pay(2, melds, yakuman("daisangen"), 1)).toEqual([-16000, -16000, 32000, 0]);
  });

  it("is nobody for other yakuman", () => {
    const melds = [pon("E", 1), pon("S", 1), pon("W", 3)];
    expect(pay(2, melds, yakuman("shousuushii"))).toEqual(NORMAL_TSUMO);
  });
});
