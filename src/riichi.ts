import { type Tile } from "./tiles.js"
import { Meld } from "./calls.js"
import { waits } from "./win.js"
import { removeOneTile } from "./hand.js"
export function isOpen(melds: readonly Meld[]): boolean {
    return melds.some((meld) => meld.type !== "closedKan")
}


export function riichiOptions(hand: readonly Tile[], melds: readonly Meld[]): Tile[] {
    if (isOpen(melds)) {
        return [];
    }
    else { 
        const riichiOptions: Tile[] = []; 
        for (const tile of hand) {
            const candidateHand = removeOneTile(hand, tile);
            if (waits(candidateHand, melds.length).length > 0 && !riichiOptions.includes(tile)) {
                riichiOptions.push(tile);
            }
        }
        return riichiOptions;
    }
} 