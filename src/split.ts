import { type Tile } from "./tiles.js";
import { countTiles, findSets, indexToTile } from "./win.js";


export type HandSet = { type: "run" | "triplet"; tile: Tile }; // tile = the lowest one
export type HandSplit = { pair: Tile; sets: HandSet[] };

export function splitHand(hand: readonly Tile[], meldCount: number = 0): HandSplit[] {
    const splits: HandSplit[] = [];
    if (hand.length !== 14 - meldCount * 3) {
        return [];
    }
    const tileArray = countTiles(hand);
    for (let i = 0; i < tileArray.length; i++) {
        if (tileArray[i]! >= 2) {
            let candidateArray = [...tileArray];
            candidateArray[i]! -= 2;
            for (const sets of findSets(candidateArray)) {
                splits.push({ pair: indexToTile(i), sets });
            }
        }
    }
    return splits;
}
