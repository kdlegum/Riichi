// Spec for the number of red fives (redFives). Your job: make these pass.
//
// Each suit has its own number, from 0 to 4. There are always four fives in a suit, so 4
// means every five in it is red.
//
//   allTiles(redFives = STANDARD_TABLE.redFives)
//   buildWall(seed, redFives = STANDARD_TABLE.redFives)
//   startRound uses the ones from its table rules
//
// Leaving it out must give exactly the same walls as before.
//
// Until now you could never hold two red fives of the same suit. Now you can.
import { describe, expect, it } from "vitest";
import { ponOptions } from "./calls.js";
import { startRound } from "./round.js";
import { STANDARD_RULES, STANDARD_TABLE, type TableRules } from "./rules.js";
import { allTiles, type Tile } from "./tiles.js";
import { buildWall } from "./wall.js";

const count = (tiles: readonly Tile[], tile: Tile) => tiles.filter((t) => t === tile).length;

describe("red fives in the tiles", () => {
  it("can be any number from 0 to 4, in each suit", () => {
    for (const suit of ["m", "p", "s"] as const) {
      for (const reds of [0, 1, 2, 3, 4]) {
        const tiles = allTiles({ m: 1, p: 1, s: 1, [suit]: reds });
        expect(tiles).toHaveLength(136);
        expect(count(tiles, `5${suit}r`)).toBe(reds);
        expect(count(tiles, `5${suit}`)).toBe(4 - reds);
      }
    }
  });

  it("can be different in every suit", () => {
    const tiles = allTiles({ m: 0, p: 2, s: 4 });
    expect((["5mr", "5pr", "5sr"] as const).map((tile) => count(tiles, tile))).toEqual([0, 2, 4]);
  });
});

describe("red fives in the wall", () => {
  it("has the number you ask for", () => {
    expect([...buildWall(1, { m: 0, p: 2, s: 1 })].sort()).toEqual(allTiles({ m: 0, p: 2, s: 1 }).sort());
  });

  it("gives the same wall as before with one per suit", () => {
    expect(buildWall(1, { m: 1, p: 1, s: 1 })).toEqual(buildWall(1));
  });

  it("comes from the table rules in a round", () => {
    const redsIn = (table?: TableRules) => {
      const state = startRound(2026, STANDARD_RULES, table);
      const tiles = [...state.hands.flat(), ...state.liveWall, ...state.deadWall];
      return (["5mr", "5pr", "5sr"] as const).map((tile) => count(tiles, tile));
    };
    expect(redsIn()).toEqual([1, 1, 1]);
    expect(redsIn({ ...STANDARD_TABLE, redFives: { m: 0, p: 2, s: 4 } })).toEqual([0, 2, 4]);
  });
});

describe("more than one red five in your hand", () => {
  it("lets you pon with any mix of them", () => {
    expect(ponOptions(["5p", "5pr", "5pr"], "5p")).toEqual([["5p", "5pr"], ["5pr", "5pr"]]);
    expect(ponOptions(["5p", "5p", "5pr"], "5pr")).toEqual([["5p", "5p"], ["5p", "5pr"]]);
    expect(ponOptions(["5pr", "5pr"], "5pr")).toEqual([["5pr", "5pr"]]);
    expect(ponOptions(["5pr", "5pr", "5pr"], "5pr")).toEqual([["5pr", "5pr"]]);
  });
});
