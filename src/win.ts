import { type Tile, getSuit, isRed, HONORS, YAOCHUUHAI } from "./tiles.js";

function redFiveAsFive(hand: readonly Tile[]): Tile[] {
    return hand.map(tile => tile.slice(0, 2) as Tile);
} 

export function isSevenPairs(hand: readonly Tile[], quadChiitoiAllowed: boolean=false): boolean {
    let normalisedHand = redFiveAsFive(hand);
    console.log(normalisedHand);
    if (normalisedHand.length !== 14) {
        return false;
    }
    const tileCounts: Record<string, number> = {};
    for (const tile of normalisedHand) {
        if (tileCounts[tile]) {
            tileCounts[tile]++;
        } else {
            tileCounts[tile] = 1;
        }
        
    }
    let pairCount = 0;
    for (const tile in tileCounts) {
        if (tileCounts[tile] === 2) {
            pairCount++;
        } else if (tileCounts[tile] === 4) {
            if (quadChiitoiAllowed) {
                pairCount += 2;
            } else {
                return false;
            }
        } else {
            return false;
        }
    }
    return pairCount === 7;
}

export function isThirteenOrphans(hand: readonly Tile[]): boolean {
    if (hand.length !== 14) {
        return false;
    }
    const tileCounts: Record<string, number> = {};
    for (const tile of hand) {
        if (tileCounts[tile]) {
            tileCounts[tile]++;
        } else {
            tileCounts[tile] = 1;
        }
    }
    let hasPair = false;
    for (const tile of YAOCHUUHAI) {
        if (!tileCounts[tile]) {
            return false;
        }
        if (tileCounts[tile] > 2) {
            return false;
        }
        if (tileCounts[tile] === 2) {
            if (hasPair) {
                return false;
            }
            hasPair = true;
        }
    }
    return hasPair ? true : false;
}

function tileToIndex(tile: Tile): number {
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

export function isStandardWin(hand: readonly Tile[]): boolean {
    if (hand.length !== 14) {
        return false;
    }
    const tileArray: number[] = new Array(34).fill(0);
    for (const tile of hand) {
        const index = tileToIndex(tile);
        tileArray[index]!++;
    }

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

function getSuitFromIndex(index: number): "m" | "p" | "s" | "honor" {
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

export function isWinningHand(hand: readonly Tile[]): boolean {
    return isSevenPairs(hand) || isThirteenOrphans(hand) || isStandardWin(hand);
}