import { describe, expect, it } from "vitest";
import { createRng } from "./rng.js";

describe("createRng", () => {
  it("gives numbers between 0 (included) and 1 (excluded)", () => {
    const rng = createRng(42);
    for (let i = 0; i < 1000; i++) {
      const n = rng();
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });

  it("gives the same sequence for the same seed", () => {
    const a = createRng(123);
    const b = createRng(123);
    for (let i = 0; i < 10; i++) {
      expect(a()).toBe(b());
    }
  });

  it("gives a different sequence for a different seed", () => {
    expect(createRng(1)()).not.toBe(createRng(2)());
  });
});
