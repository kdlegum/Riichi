import type { Rng } from "./rng.js";

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
    const newItems = items.slice();
    for (let i = items.length-1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [newItems[i], newItems[j]] = [newItems[j]!, newItems[i]!];
    }
    return newItems;
}