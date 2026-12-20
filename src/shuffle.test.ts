// Spec for src/shuffle.ts. Your job: make these pass.
import { describe, expect, it } from "vitest";
import { createRng } from "./rng.js";
import { shuffle } from "./shuffle.js";

const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe("shuffle", () => {
  it("keeps exactly the same items, just reordered", () => {
    const result = shuffle(numbers, createRng(1));
    expect(result).toHaveLength(numbers.length);
    expect([...result].sort((a, b) => a - b)).toEqual(numbers);
  });

  it("does not change the array you give it", () => {
    const input = [...numbers];
    shuffle(input, createRng(1));
    expect(input).toEqual(numbers);
  });

  it("actually changes the order", () => {
    expect(shuffle(numbers, createRng(1))).not.toEqual(numbers);
  });

  it("gives the same order for the same seed", () => {
    expect(shuffle(numbers, createRng(7))).toEqual(shuffle(numbers, createRng(7)));
  });

  it("gives a different order for a different seed", () => {
    expect(shuffle(numbers, createRng(7))).not.toEqual(shuffle(numbers, createRng(8)));
  });

  it("works on any kind of item, not just numbers", () => {
    const result = shuffle(["a", "b", "c"], createRng(1));
    expect([...result].sort()).toEqual(["a", "b", "c"]);
  });

  it("is fair: every order comes up about equally often", () => {
    // [1, 2, 3] can come out in 6 orders. Shuffle it 60,000 times and count each.
    // A fair shuffle gives each order about 10,000 times. Some shuffles that
    // look right are secretly biased, and this test catches them.
    const counts = new Map<string, number>();
    const rng = createRng(2026);
    for (let i = 0; i < 60_000; i++) {
      const key = shuffle([1, 2, 3], rng).join("");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(6);
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(9_500);
      expect(count).toBeLessThan(10_500);
    }
  });
});
