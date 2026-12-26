import { type Tile } from "./tiles.js";
import { countTiles, getSuitFromIndex, indexToTile } from "./win.js";

export type HandSet = { type: "run" | "triplet"; tile: Tile }; // tile = the lowest one
export type HandSplit = { pair: Tile; sets: HandSet[] };

// Every way to turn these counts into sets, with nothing left over.
function findSets(tileArray: number[]): HandSet[][] {
    const i = tileArray.findIndex((count) => count > 0); // lowest tile left
    if (i === -1) return [[]]; // no tiles left: one way, using no sets

    const tile = indexToTile(i);
    const answers: HandSet[][] = [];

    if (tileArray[i]! >= 3) {
        const rest = [...tileArray];
        rest[i]! -= 3;
        for (const sets of findSets(rest)) {
            answers.push([{ type: "triplet", tile }, ...sets]);
        }
    }

    // the same again, for a run starting at i
    const suit = getSuitFromIndex(i);
    if (i % 9 <= 6 && suit !== "honor") {
        if (tileArray[i + 1]! > 0 && tileArray[i + 2]! > 0) {
            const rest = [...tileArray];
            rest[i]!--;
            rest[i + 1]!--;
            rest[i + 2]!--;
            for (const sets of findSets(rest)) {
                if (sets.some((set) => set.type === "triplet" && set.tile === tile)) continue;
                answers.push([{ type: "run", tile }, ...sets]);
            }
        }
    }

    return answers;
}

export function splitHand(hand: readonly Tile[], meldCount: number = 0): HandSplit[] {
    const splits: HandSplit[] = [];
    if (hand.length !== 14 - meldCount * 3) {
        return [];
    }
    const tileArray = countTiles(hand);
    for (let i = 0; i < tileArray.length; i++) {
        if (tileArray[i]! >= 2) {
            const candidateArray = [...tileArray];
            candidateArray[i]! -= 2;
            for (const sets of findSets(candidateArray)) {
                splits.push({ pair: indexToTile(i), sets });
            }
        }
    }
    return splits;
}
