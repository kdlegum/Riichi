import { closedKanOptions, meldTiles, type Meld } from "./calls.js";
import { removeOneTile } from "./hand.js";
import type { Tile } from "./tiles.js";
import { tileToIndex, waits } from "./win.js";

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
        if (isTenpai(handAfter, melds, quadChiitoiAllowed)) {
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

export function isTenpai(hand: readonly Tile[], melds: readonly Meld[], quadChiitoiAllowed: boolean = false): boolean {
    // You are tenpai if at least one of the tiles in waits are not all used up in your hand and melds.
    const wholeHand = [...hand, ...melds.flatMap((meld) => meldTiles(meld))];
    return waits(hand, melds.length, quadChiitoiAllowed).some((wait) => wholeHand.filter((t) => tileToIndex(t) === tileToIndex(wait)).length !== 4);
}
