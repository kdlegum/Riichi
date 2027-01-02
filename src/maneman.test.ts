// Spec for 真似満: throw the same tiles as somebody else, from your very first discard, and they
// have to pay you. Your job: make these pass.
//
// New in TableRules:  maneman: boolean     false in STANDARD_TABLE (Jantama doesn't have it)
//
// Parts 1 and 2 are two small functions in a new file, src/maneman.ts:
//
//   manemanPoints(turns: number): number
//     What copying for this many turns is worth in total:
//       less than 5   nothing
//       5             mangan       8000
//       6 or 7        haneman     12000
//       8, 9 or 10    baiman      16000
//       11 or more    sanbaiman   24000
//
//   isCopying(copied: readonly Tile[], copier: readonly Tile[]): boolean
//     Is every tile of `copier` the same as the tile of `copied` in the same turn? `copied` may
//     have more tiles. A red five is the same as a normal five.
//
// Parts 3 and 4 are in round.ts.
//   - The copied player pays the copier straight away, in `scores`, and the round goes on.
//   - If the copying goes on, they only pay the difference with what they paid before.
//   - You can only copy somebody who throws before you in each turn: a lower seat number. So the
//     dealer can be copied, but can't copy.
//   - If you copy two players at once, both pay.
//   - Like the riichi stick, it's paid when nobody wins on the tile.
//   - It stops for everybody as soon as somebody makes a pon, a chi or an open kan. What was
//     already paid stays paid. A closed kan is fine.
//   - Part 4: if you are still copying when the wall runs out (for at least 5 turns), it's a
//     yakuman: 32000 in total. Again, only the difference is paid.
import { describe, expect, it } from "vitest";
import type { Meld } from "./calls.js";
import { parseHand } from "./hand.js";
import { isCopying, manemanPoints } from "./maneman.js";
import { applyAction, startRound, type RoundState } from "./round.js";
import { STANDARD_RULES, STANDARD_TABLE } from "./rules.js";
import type { Tile } from "./tiles.js";

const MANEMAN = { ...STANDARD_TABLE, maneman: true };

// Nobody can call or win on an honor with these.
const JUNK = "147m 258p 369s ESWN";
const TILES: Tile[] = ["1m", "9p", "4s", "2m", "7p", "3s", "8m", "1p", "6s", "5m", "3p", "9s", "7m", "2p", "8s", "6m", "P", "F"];
const OTHER: Tile[] = ["9m", "1s", "6p", "3m", "2s", "8p", "4m", "7s", "4p", "1m", "9p", "4s", "2m", "7p", "3s", "8m", "1p", "6s"];

/** This seat throws `tile`. The discards are from before that. */
function throws(seat: number, tile: Tile, discards: Tile[][], changes: Partial<RoundState> = {}): RoundState {
  const hands = [JUNK, JUNK, JUNK, JUNK].map(parseHand);
  const state: RoundState = {
    ...startRound(2026, STANDARD_RULES, MANEMAN),
    hands: hands.with(seat, [...hands[seat]!, tile]),
    discards,
    turn: seat,
    phase: "discard",
    ...changes,
  };
  return applyAction(state, { type: "discard", tile });
}

/** South has copied East so far, and now throws the tile that makes it this many turns. */
function southCopiesEast(turns: number, changes: Partial<RoundState> = {}): number[] {
  const same = TILES.slice(0, turns - 1);
  return throws(1, "P", [[...same, "P"], same, OTHER.slice(0, turns - 1), OTHER.slice(0, turns - 1).toReversed()], changes).scores;
}

const EVEN = [25000, 25000, 25000, 25000];

describe("part 1: manemanPoints", () => {
  it("is nothing before the fifth turn", () => {
    expect([0, 1, 4].map(manemanPoints)).toEqual([0, 0, 0]);
  });

  it("goes up with the turns", () => {
    expect([5, 6, 7, 8, 9, 10, 11, 12, 18].map(manemanPoints)).toEqual([8000, 12000, 12000, 16000, 16000, 16000, 24000, 24000, 24000]);
  });
});

describe("part 2: isCopying", () => {
  it("compares the tiles turn by turn", () => {
    expect(isCopying(["1m", "E", "9p"], ["1m", "E", "9p"])).toBe(true);
    expect(isCopying(["1m", "E", "9p"], ["1m", "9p", "E"])).toBe(false);
    expect(isCopying(["1m", "E", "9p"], ["2m", "E", "9p"])).toBe(false); // not from the first tile
  });

  it("is fine if the copied player is one tile ahead", () => {
    expect(isCopying(["1m", "E", "9p"], ["1m", "E"])).toBe(true);
  });

  it("is over if the copied player has fewer tiles", () => {
    expect(isCopying(["1m", "E"], ["1m", "E", "9p"])).toBe(false);
  });

  it("sees a red five as a five", () => {
    expect(isCopying(["5mr", "5p"], ["5m", "5pr"])).toBe(true);
    expect(isCopying(["5mr"], ["5p"])).toBe(false);
  });
});

describe("part 3: during the round", () => {
  it("pays a mangan for the fifth turn", () => {
    expect(southCopiesEast(5)).toEqual([17000, 33000, 25000, 25000]);
  });

  it("pays nothing before that", () => {
    expect(southCopiesEast(4)).toEqual(EVEN);
  });

  it("only pays the difference after that", () => {
    expect(southCopiesEast(6)).toEqual([21000, 29000, 25000, 25000]); // mangan to haneman
    expect(southCopiesEast(7)).toEqual(EVEN); // still haneman
    expect(southCopiesEast(8)).toEqual([21000, 29000, 25000, 25000]); // haneman to baiman
    expect(southCopiesEast(11)).toEqual([17000, 33000, 25000, 25000]); // baiman to sanbaiman
    expect(southCopiesEast(12)).toEqual(EVEN);
  });

  it("lets the round go on", () => {
    const same = TILES.slice(0, 4);
    const state = throws(1, "P", [[...same, "P"], same, OTHER.slice(0, 4), OTHER.slice(4, 8)]);
    expect(state).toMatchObject({ phase: "draw", turn: 2, result: null });
  });

  it("works between any two players", () => {
    const same = TILES.slice(0, 4);
    // North copies South. Both aren't the dealer.
    const discards = [OTHER.slice(0, 5), [...same, "P" as const], OTHER.slice(5, 10), same];
    expect(throws(3, "P", discards).scores).toEqual([25000, 17000, 25000, 33000]);
  });

  it("is paid by both if you copy two players", () => {
    const same = TILES.slice(0, 4);
    const five: Tile[] = [...same, "P"];
    expect(throws(2, "P", [five, five, same, OTHER.slice(0, 4)]).scores).toEqual([17000, 17000, 41000, 25000]);
  });

  it("isn't paid to the player who threw the tiles first", () => {
    const four = TILES.slice(0, 4);
    // East has thrown the same four tiles as the others, and now throws a fifth one.
    expect(throws(0, "P", [four, four, OTHER.slice(0, 4), OTHER.slice(4, 8)]).scores).toEqual(EVEN);
  });

  it("is over after one different tile", () => {
    const east: Tile[] = [...TILES.slice(0, 6), "P"];
    const south: Tile[] = ["9m", ...TILES.slice(1, 6)];
    expect(throws(1, "P", [east, south, OTHER.slice(0, 6), OTHER.slice(6, 12)]).scores).toEqual(EVEN);
  });

  it("is over after a pon, a chi or an open kan", () => {
    const pon: Meld = { type: "pon", called: "C", consumed: ["C", "C"], from: 2 };
    const chi: Meld = { type: "chi", called: "3m", consumed: ["4m", "5m"], from: 2 };
    const openKan: Meld = { type: "openKan", called: "C", consumed: ["C", "C", "C"], from: 2 };
    for (const meld of [pon, chi, openKan]) {
      expect(southCopiesEast(5, { melds: [[], [], [], [meld]] })).toEqual(EVEN);
    }
  });

  it("goes on after a closed kan", () => {
    const closedKan: Meld = { type: "closedKan", consumed: ["C", "C", "C", "C"] };
    expect(southCopiesEast(5, { melds: [[], [], [], [closedKan]] })).toEqual([17000, 33000, 25000, 25000]);
  });

  it("is off in the standard rules", () => {
    expect(STANDARD_TABLE.maneman).toBe(false);
    expect(southCopiesEast(5, { table: STANDARD_TABLE })).toEqual(EVEN);
  });

  it("is only paid if nobody wins on the tile", () => {
    const same = TILES.slice(0, 4);
    const hands = [JUNK, `${JUNK} P`, "123m 456p 789s 11s PP", JUNK].map(parseHand); // West can win on P
    const state = throws(1, "P", [[...same, "P"], same, OTHER.slice(4, 8), OTHER.slice(0, 4)], { hands });
    expect(state).toMatchObject({ phase: "ron", callers: [2], scores: EVEN });
    expect(applyAction(state, { type: "ron" }).scores).toEqual(EVEN);
    expect(applyAction(state, { type: "pass" }).scores).toEqual([17000, 33000, 25000, 25000]);
  });
});

describe("part 4: when the wall runs out", () => {
  const LAST = { liveWall: [] };

  it("is a yakuman if you copied every tile", () => {
    // The 17th turn. South got 24000 before, and now the other 8000.
    expect(southCopiesEast(17, LAST)).toEqual([17000, 33000, 25000, 25000]);
  });

  it("also counts if somebody else throws the last tile", () => {
    // East has one tile more than West, who copied them. South throws the last tile.
    const state = throws(1, "P", [[...TILES.slice(0, 17), "N"], OTHER.slice(0, 17), TILES.slice(0, 17), OTHER.slice(0, 17).toReversed()], LAST);
    expect(state.scores).toEqual([17000, 25000, 33000, 25000]);
  });

  it("pays everything that's missing at once", () => {
    // A sixth turn is a haneman: 4000 more. Then from 12000 to 32000.
    expect(southCopiesEast(6, LAST)).toEqual([1000, 49000, 25000, 25000]);
  });

  it("needs at least five turns", () => {
    expect(southCopiesEast(4, LAST)).toEqual(EVEN);
  });

  it("isn't paid if the copying stopped", () => {
    const south: Tile[] = [...TILES.slice(0, 15), "N"];
    const state = throws(1, "P", [[...TILES.slice(0, 16), "P"], south, OTHER.slice(0, 16), OTHER.slice(0, 16).toReversed()], LAST);
    expect(state.scores).toEqual(EVEN);
    const chi: Meld = { type: "chi", called: "3m", consumed: ["4m", "5m"], from: 2 };
    expect(southCopiesEast(17, { ...LAST, melds: [[], [], [], [chi]] })).toEqual(EVEN);
  });

  it("is off in the standard rules", () => {
    expect(southCopiesEast(17, { ...LAST, table: STANDARD_TABLE })).toEqual(EVEN);
  });
});
