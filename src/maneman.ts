import { type Tile } from "./tiles.js"
import { tileToIndex } from "./win.js"
export function manemanPoints(turns: number) {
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

export function isCopying(copied: Tile[], copier: Tile[]): boolean {
    let count = 0;
    if (copied.length < copier.length) {
        return false;
    }
    while (tileToIndex(copied[count]!) === tileToIndex(copier[count]!)) {
        count++;
        if (count === copier.length) {
            return true;
        }
    }
    return false;
}