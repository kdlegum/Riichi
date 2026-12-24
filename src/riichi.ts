import { type Tile } from "./tiles.js"
import { Meld } from "./calls.js"
import { waits } from "./win.js"
import { removeOneTile } from "./hand.js"
import { closedKanOptions } from "./calls.js"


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

export function riichiKanOptions(hand: readonly Tile[], melds: readonly Meld[]): Tile[][] {
    const options: Tile[][] = [];
    const allClosedKans = closedKanOptions(hand);
    const drawn = hand.at(-1)!;
    const handBefore = hand.slice(0, -1);
    const waitsBefore = waits(handBefore, melds.length);
    for (const option of allClosedKans) {
        if (waitsBefore.join() === waits(hand.filter((t) => !option.includes(t)), melds.length+1 ).join() && option.includes(drawn)) {
            options.push(option);
        }
    }
    return options;
}