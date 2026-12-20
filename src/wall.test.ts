// Spec for src/wall.ts. Your job: make these pass.
import { describe, expect, it } from "vitest";
import { allTiles } from "./tiles.js";
import { buildWall } from "./wall.js";

describe("buildWall", () => {
  it("contains all 136 tiles", () => {
    const wall = buildWall(1);
    expect(wall).toHaveLength(136);
    expect([...wall].sort()).toEqual(allTiles().sort());
  });

  it("is shuffled", () => {
    expect(buildWall(1)).not.toEqual(allTiles());
  });

  it("gives the same wall for the same seed", () => {
    expect(buildWall(99)).toEqual(buildWall(99));
  });

  it("gives a different wall for a different seed", () => {
    expect(buildWall(99)).not.toEqual(buildWall(100));
  });
});
