import { closedKanOptions, type Meld } from "./calls.js";
import { removeOneTile } from "./hand.js";
import type { Tile } from "./tiles.js";
import { waits } from "./win.js";

export function isOpen(melds: readonly Meld[]): boolean {
    return melds.some((meld) => meld.type !== "closedKan");
}

// Which tiles could you throw and be tenpai?
export function riichiOptions(hand: readonly Tile[], melds: readonly Meld[], quadChiitoiAllowed: boolean = false): Tile[] {
    if (isOpen(melds)) {
        return [];
    }
    const options: Tile[] = [];
    for (const tile of new Set(hand)) {
        const handAfter = removeOneTile(hand, tile);
        if (waits(handAfter, melds.length, quadChiitoiAllowed).length > 0) {
            options.push(tile);
        }
    }
    return options;
}

// In riichi, a kan must use the tile you just drew and leave your waits the same.
export function riichiKanOptions(hand: readonly Tile[], melds: readonly Meld[], quadChiitoiAllowed: boolean = false): Tile[][] {
    const drawn = hand.at(-1)!;
    const waitsBefore = waits(hand.slice(0, -1), melds.length, quadChiitoiAllowed);
    return closedKanOptions(hand).filter((option) => {
        const handAfter = hand.filter((tile) => !option.includes(tile));
        const waitsAfter = waits(handAfter, melds.length + 1, quadChiitoiAllowed);
        return option.includes(drawn) && waitsAfter.join() === waitsBefore.join();
    });
}
