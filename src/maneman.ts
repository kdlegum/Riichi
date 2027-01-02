import { type Tile } from "./tiles.js"
import { tileToIndex } from "./win.js"

// What copying somebody for this many turns is worth in total.
export function manemanPoints(turns: number): number {
    if (turns < 5) {
        return 0
    }
    else if (turns === 5) {
        return 8000
    }
    else if (turns <= 7) {
        return 12000
    }
    else if (turns <= 10) {
        return 16000
    }
    else {
        return 24000
    }
}

// Has `copier` thrown the same tiles as `copied`, from the first turn on?
export function isCopying(copied: readonly Tile[], copier: readonly Tile[]): boolean {
    if (copied.length < copier.length) {
        return false;
    }
    return copier.every((tile, i) => tileToIndex(tile) === tileToIndex(copied[i]!));
}
