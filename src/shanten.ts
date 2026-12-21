import { countTiles, tileToIndex } from "./win.js";
import { allTiles, isRed, type Tile, YAOCHUUHAI } from "./tiles.js";
import { sortHand } from "./hand.js";

export type Ukeire = {
    tiles: Tile[];
    count: number;
};

export type DiscardOption = {
    discard: Tile;
    shanten: number;
    ukeire: Ukeire;   
};

export function sevenPairsShanten(hand: readonly Tile[], quadChiitoiAllowed: boolean = false): number {
    if (hand.length > 14) {
        throw new Error("Hand has too many tiles");
    }
    const counts = countTiles(hand);
    let pairs = 0;
    let kinds = 0;
    for (const count of counts) {
        if (count >= 1) kinds++;
        if (count >= 2) pairs++;
        if (quadChiitoiAllowed && count === 4) pairs++;
    }
    return quadChiitoiAllowed ? 6 - pairs : 6 - pairs + Math.max(0, 7 - kinds);
}

export function thirteenOrphansShanten(hand: readonly Tile[]): number {
    if (hand.length > 14) {
        throw new Error("Hand has too many tiles");
    }
    const counts = countTiles(hand);
    let hasPair = false;
    let kinds = 0;
    for (const tile of YAOCHUUHAI) {
        const count = counts[tileToIndex(tile)]!;
        if (count >= 1) kinds++;
        if (count >= 2) hasPair = true;
    }
    return 13 - kinds - (hasPair ? 1 : 0);
}
export function standardShanten(hand: readonly Tile[]): number {
    const counts = countTiles(hand);
    let best = 8;

    function search(i: number, sets: number, partials: number, hasPair: boolean): void {
        while (i < 34 && counts[i] === 0) i++;    // skip to the next tile you hold
        if (i === 34) {
            // nothing left: score this split
            const usable = Math.min(partials, 4 - sets);
            const score = 8 - 2 * sets - usable - (hasPair ? 1 : 0);
            best = Math.min(best, score);
            return;
        }

        // 1. triplet
        if (counts[i]! >= 3) {
            counts[i]! -= 3;
            search(i, sets + 1, partials, hasPair);
            counts[i]! += 3;                       
        }

        // 2. run          
        if (i < 27 && i % 9 <= 6 && counts[i]! >= 1 && counts[i + 1]! >= 1 && counts[i + 2]! >= 1) {
            counts[i]!--;
            counts[i + 1]!--;
            counts[i + 2]!--;
            search(i, sets + 1, partials, hasPair);
            counts[i]!++;
            counts[i + 1]!++;
            counts[i + 2]!++;
        }

        // 3. hand's pair 
        if (!hasPair && counts[i]! >= 2) {
            counts[i]! -= 2;
            search(i, sets, partials, true);
            counts[i]! += 2;
        }

        // 4. pair partial to become triplet
        if (counts[i]! >= 2) {
            counts[i]! -= 2;
            search(i, sets, partials + 1, hasPair);
            counts[i]! += 2;
        }

        // 5. i, i+1       (i < 27, i % 9 <= 7)
        if (i < 27 && i % 9 <= 7 && counts[i]! >= 1 && counts[i + 1]! >= 1) {
            counts[i]!--;
            counts[i + 1]!--;
            search(i, sets, partials + 1, hasPair);
            counts[i]!++;
            counts[i + 1]!++;
        }

        // 6. i, i+2   (i < 27, i % 9 <= 6)
        if (i < 27 && i % 9 <= 6 && counts[i]! >= 1 && counts[i + 2]! >= 1) {
            counts[i]!--;
            counts[i + 2]!--;
            search(i, sets, partials + 1, hasPair);
            counts[i]!++;
            counts[i + 2]!++;
        }

        // 7. junk
        counts[i]!--;
        search(i, sets, partials, hasPair);
        counts[i]!++;
    }

    search(0, 0, 0, false);
    return best;
}

export function shanten(hand: readonly Tile[], quadChiitoiAllowed: boolean = false): number {
    if (hand.length > 14) {
        throw new Error("Hand has too many tiles");
    }
    const sevenPairs = sevenPairsShanten(hand, quadChiitoiAllowed);
    const thirteenOrphans = thirteenOrphansShanten(hand);
    const standard = standardShanten(hand);
    return Math.min(sevenPairs, thirteenOrphans, standard);
}

export function ukeire(hand: readonly Tile[], quadChiitoiAllowed: boolean = false): Ukeire {
    if (hand.length !== 13) {
        throw new Error("Hand has incorrect number of tiles");
    }
    const currentShanten = shanten(hand, quadChiitoiAllowed);
    const counts = countTiles(hand);
    const tiles: Tile[] = [];
    const kinds = sortHand(Array.from(new Set(allTiles().map(tile =>
        isRed(tile) ? `${tile[0]}${tile[1]}` as Tile : tile
    ))));

    let count = 0;
    for (const tile of kinds) {
        const held = counts[tileToIndex(tile)]!;
        if (held < 4) {
            const newHand = [...hand, tile];
            if (shanten(newHand, quadChiitoiAllowed) < currentShanten) {
                tiles.push(tile);
                count += 4 - held;
            }
        }
    }
    return { tiles, count };
}

export function discardOptions(hand: readonly Tile[], quadChiitoiAllowed: boolean = false): DiscardOption[] {
    // Each entry says what the shanten would be if you discarded that tile and how many such tiles there are.
    // Then, sort by lowest shanten, then highest count, then give red fives priority, then by sortHand.
    if (hand.length !== 14) {
        throw new Error("Hand has incorrect number of tiles");
    }
    const seenTiles = new Set<Tile>();
    const options: DiscardOption[] = [];
    for (const tile of hand) {
        if (!seenTiles.has(tile)) {
            seenTiles.add(tile);
            const index = hand.indexOf(tile);
            const newHand = hand.toSpliced(index, 1);
            const shantenAfterDiscard = shanten(newHand, quadChiitoiAllowed);
            const ukeireAfterDiscard = ukeire(newHand, quadChiitoiAllowed);
            options.push({
                discard: tile,
                shanten: shantenAfterDiscard,
                ukeire: ukeireAfterDiscard
            });
        }
    }
    options.sort((a, b) => {
        if (a.shanten !== b.shanten) {
            return a.shanten - b.shanten;
        }
        if (a.ukeire.count !== b.ukeire.count) {
            return b.ukeire.count - a.ukeire.count;
        }
        if (isRed(a.discard) && !isRed(b.discard)) {
            return -1;
        }
        if (!isRed(a.discard) && isRed(b.discard)) {
            return 1;
        }
        const sortedA = sortHand([a.discard])[0]!;
        const sortedB = sortHand([b.discard])[0]!;
        return sortedA.localeCompare(sortedB);
    });
    return options;
}

