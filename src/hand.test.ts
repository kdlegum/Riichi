// Spec for src/hand.ts. Your job: make these pass.
import { describe, expect, it } from "vitest";
import { formatHand, sortHand } from "./hand.js";
import type { Tile } from "./tiles.js";
import { getSuit } from "./tiles.js";

describe("sortHand", () => {
  it("puts man, then pin, then sou, then honours", () => {
    expect(sortHand(["E", "1s", "1p", "1m"])).toEqual(["1m", "1p", "1s", "E"]);
  });

  it("puts numbers in order within a suit", () => {
    expect(sortHand(["9m", "1m", "5m", "3m"])).toEqual(["1m", "3m", "5m", "9m"]);
  });

  it("puts honours in the order E S W N P F C", () => {
    expect(sortHand(["C", "P", "N", "E", "F", "W", "S"])).toEqual(["E", "S", "W", "N", "P", "F", "C"]);
  });

  it("puts a red five right after the plain fives of its suit", () => {
    expect(sortHand(["6p", "5pr", "4p", "5p"])).toEqual(["4p", "5p", "5pr", "6p"]);
  });

  it("does not change the hand you give it", () => {
    const hand: Tile[] = ["3m", "1m", "2m"];
    sortHand(hand);
    expect(hand).toEqual(["3m", "1m", "2m"]);
  });
});

describe("formatHand", () => {
  // The short way mahjong players write hands: numbers grouped by suit,
  // with the suit letter once at the end. A red five is written as 0.
  it("groups number tiles by suit", () => {
    expect(formatHand(["1m", "2m", "3m", "4p", "5p", "6p"])).toBe("123m 456p");
  });

  it("sorts the hand first", () => {
    expect(formatHand(["3m", "9s", "1m", "2m"])).toBe("123m 9s");
  });

  it("writes a red five as 0", () => {
    expect(formatHand(["4s", "5sr", "6s"])).toBe("406s");
  });

  it("writes honours as their letters at the end", () => {
    expect(formatHand(["E", "1m", "C", "E"])).toBe("1m EEC");
  });

  it("formats a full 13-tile hand", () => {
    const hand: Tile[] = ["1m", "2m", "3m", "5p", "5pr", "7p", "8p", "9p", "2s", "3s", "4s", "N", "N"];
    expect(formatHand(hand)).toBe("123m 50789p 234s NN");
  });

  it("gives an empty string for an empty hand", () => {
    expect(formatHand([])).toBe("");
  });
});
