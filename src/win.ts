import { HandSet } from "./split.js";
import { type Tile, getSuit, TILE_KINDS, YAOCHUUHAI } from "./tiles.js";

// Turns a hand into 34 counts, one per kind of tile:
// 0-8 are 1m-9m, 9-17 are 1p-9p, 18-26 are 1s-9s, 27-33 are E S W N P F C.
// A red five counts as a plain five.
export function countTiles(hand: readonly Tile[]): number[] {
    const counts: number[] = new Array(34).fill(0);
    for (const tile of hand) {
        counts[tileToIndex(tile)]!++;
    }
    return counts;
}

export function isSevenPairs(hand: readonly Tile[], quadChiitoiAllowed: boolean = false): boolean {
    if (hand.length !== 14) {
        return false;
    }
    let pairCount = 0;
    for (const count of countTiles(hand)) {
        if (count === 2) {
            pairCount++;
        } else if (count === 4 && quadChiitoiAllowed) {
            pairCount += 2;
        } else if (count !== 0) {
            return false;
        }
    }
    return pairCount === 7;
}

export function isThirteenOrphans(hand: readonly Tile[]): boolean {
    if (hand.length !== 14) {
        return false;
    }
    const counts = countTiles(hand);
    let hasPair = false;
    for (const tile of YAOCHUUHAI) {
        const count = counts[tileToIndex(tile)]!;
        if (count === 0 || count > 2) {
            return false;
        }
        if (count === 2) {
            if (hasPair) {
                return false;
            }
            hasPair = true;
        }
    }
    return hasPair;
}

export function tileToIndex(tile: Tile): number {
    const suit = getSuit(tile);
    if (suit === "honor") {
        switch (tile) {
            case "E": return 27;
            case "S": return 28;
            case "W": return 29;
            case "N": return 30;
            case "P": return 31;
            case "F": return 32;
            case "C": return 33;
        }
    } else {
        const rank = parseInt(tile[0]!);
        switch (suit) {
            case "m": return rank - 1;
            case "p": return rank + 8;
            case "s": return rank + 17;
        }
    }
    throw new Error(`Invalid tile: ${tile}`);
}

// The other way round: 0 is 1m, 27 is E. Never gives a red five.
export function indexToTile(index: number): Tile {
    const tile = TILE_KINDS[index];
    if (tile === undefined) {
        throw new Error(`Invalid tile index: ${index}`);
    }
    return tile;
}

export function isStandardWin(hand: readonly Tile[], meldCount: number = 0): boolean {
    if (hand.length !== 14 - meldCount * 3) {
        return false;
    }
    const tileArray = countTiles(hand);

    // Check for a pair and then check if the rest can form valid sets
    for (let i = 0; i < 34; i++) {
        if (tileArray[i]! >= 2) {
            tileArray[i]! -= 2; // Remove the pair
            if (canFormSets([...tileArray])) {
                return true;
            }
            tileArray[i]! += 2; // Restore the pair
        }
    }
    return false;
}

export function getSuitFromIndex(index: number): "m" | "p" | "s" | "honor" {
    if (index < 9) {
        return "m";
    } else if (index < 18) {
        return "p";
    } else if (index < 27) {
        return "s";
    } else {
        return "honor";
    }
}

function canFormSets(tileArray: number[]): boolean {
    for (let i = 0; i < 34; i++) {
        while (tileArray[i]! > 0) {
            // Try to form a triplet
            if (tileArray[i]! >= 3) {
                // We can immediately remove the triplet since we check all toitsu
                tileArray[i]! -= 3;
                continue;
            }

            // Try to form a sequence (only for numbered tiles)
            const suit = getSuitFromIndex(i);
            if (suit !== "honor" && i % 9 <= 6) {
                if (tileArray[i]! > 0 && tileArray[i + 1]! > 0 && tileArray[i + 2]! > 0) {
                    tileArray[i]!--;
                    tileArray[i + 1]!--;
                    tileArray[i + 2]!--;
                    continue;
                }
            }

            return false; // Cannot form a valid set
        }
    }
    return true;
}

export function findSets(tileArray: number[]): HandSet[][] {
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

export function isWinningHand(hand: readonly Tile[], meldCount: number = 0): boolean {
    return meldCount === 0 ? isSevenPairs(hand) || isThirteenOrphans(hand) || isStandardWin(hand) : isStandardWin(hand, meldCount);
}

export function waits(hand: readonly Tile[], meldCount: number = 0): Tile[] {
    const found: Tile[] = [];
    for (const tile of TILE_KINDS) {
        // would hand + tile be a winning hand? push tile
        if (isWinningHand([...hand, tile], meldCount)) {
            found.push(tile);
        }
    }
    return found;
}