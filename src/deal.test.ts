// Spec for src/deal.ts. Your job: make these pass.
import { describe, expect, it } from "vitest";
import { deal } from "./deal.js";
import { buildWall } from "./wall.js";

describe("deal", () => {
  const wall = buildWall(2026);
  const result = deal(wall);

  it("gives 4 players 13 tiles each", () => {
    expect(result.hands).toHaveLength(4);
    for (const hand of result.hands) {
      expect(hand).toHaveLength(13);
    }
  });

  it("sets aside the last 14 tiles of the wall as the dead wall", () => {
    // The dead wall holds the dora indicators and the replacement tiles for kans.
    expect(result.deadWall).toEqual(wall.slice(-14));
  });

  it("leaves 70 tiles in the live wall to draw from", () => {
    // 136 - 4 × 13 - 14 = 70
    expect(result.liveWall).toHaveLength(70);
  });

  it("uses every tile exactly once", () => {
    const everything = [...result.hands.flat(), ...result.liveWall, ...result.deadWall];
    expect(everything.sort()).toEqual([...wall].sort());
  });

  it("does not change the wall you give it", () => {
    const copy = [...wall];
    deal(wall);
    expect(wall).toEqual(copy);
  });
});
