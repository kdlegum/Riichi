// These tests describe what src/tiles.ts should do. They are the "spec".
// They will fail (red) until tiles.ts exists and works. Your job: make them pass (green).
import { describe, expect, it } from "vitest";
import { allTiles, getSuit, isHonor, isRed, isTerminal, type Tile } from "./tiles.js";

// How many times does `tile` appear in `tiles`?
function count(tiles: Tile[], tile: Tile): number {
  return tiles.filter((t) => t === tile).length;
}

const SUITS = ["m", "p", "s"]; // man (characters), pin (circles), sou (bamboo)
const HONORS: Tile[] = ["E", "S", "W", "N", "P", "F", "C"]; // winds, then white, green, red dragons

describe("allTiles", () => {
  const tiles = allTiles();

  it("has 136 tiles", () => {
    expect(tiles).toHaveLength(136);
  });

  it("has 4 of every number tile except the fives", () => {
    for (const suit of SUITS) {
      for (const rank of [1, 2, 3, 4, 6, 7, 8, 9]) {
        expect(count(tiles, `${rank}${suit}` as Tile)).toBe(4);
      }
    }
  });

  it("has 3 plain fives and 1 red five in each suit", () => {
    for (const suit of SUITS) {
      expect(count(tiles, `5${suit}` as Tile)).toBe(3);
      expect(count(tiles, `5${suit}r` as Tile)).toBe(1);
    }
  });

  it("has 4 of every honour tile", () => {
    for (const honor of HONORS) {
      expect(count(tiles, honor)).toBe(4);
    }
  });

  it("gives back a new array each time", () => {
    // If two calls shared one array, shuffling one game's wall would scramble the next.
    expect(allTiles()).not.toBe(allTiles());
  });
});

describe("isHonor", () => {
  it("is true for winds and dragons", () => {
    for (const honor of HONORS) {
      expect(isHonor(honor)).toBe(true);
    }
  });

  it("is false for number tiles", () => {
    expect(isHonor("1m")).toBe(false);
    expect(isHonor("9s")).toBe(false);
    expect(isHonor("5pr")).toBe(false);
  });
});

describe("isRed", () => {
  it("is true only for the red fives", () => {
    expect(isRed("5mr")).toBe(true);
    expect(isRed("5pr")).toBe(true);
    expect(isRed("5sr")).toBe(true);
    expect(isRed("5m")).toBe(false);
    expect(isRed("C")).toBe(false); // the red dragon is not a red five!
  });
});

describe("isTerminal", () => {
  it("is true only for the 1s and 9s", () => {
    expect(isTerminal("1m")).toBe(true);
    expect(isTerminal("9p")).toBe(true);
    expect(isTerminal("1s")).toBe(true);
    expect(isTerminal("9s")).toBe(true);
    expect(isTerminal("5mr")).toBe(false);
    expect(isTerminal("E")).toBe(false);
  });
});

describe("getSuit", () => {
  it("returns the suit for number tiles", () => {
    expect(getSuit("1m")).toBe("m");
    expect(getSuit("9p")).toBe("p");
    expect(getSuit("5s")).toBe("s");
  });

  it("returns 'honor' for honor tiles", () => {
    expect(getSuit("E")).toBe("honor");
    expect(getSuit("P")).toBe("honor");
  });
});