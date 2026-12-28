import { sortHand } from "./hand.js";
import { isHonor, isRed, TILE_KINDS, type Tile } from "./tiles.js";
import { getSuitFromIndex, indexToTile, tileToIndex } from "./win.js";

export type Meld = | {
    type: "pon" | "chi" | "openKan" | "addedKan",
    called: Tile,
    consumed: Tile[],
    from: number
}
| { type: "closedKan"; consumed: Tile[] };

export function ponOptions(hand: readonly Tile[], tile: Tile): Tile[][] {
    // every tile in hand of the same kind (5m and 5mr count as the same)
    const matches = hand.filter((t) => tileToIndex(t) === tileToIndex(tile));
    const plain = matches.filter((t) => !isRed(t));
    const red = matches.filter((t) => isRed(t));

    const options: Tile[][] = [];
    // if there are at least two plain tiles, push [plain, plain]
    // if there's at least one plain and one red, push [plain, red]
    if (plain.length >= 2) {
        options.push([plain[0]!, plain[1]!]);
    }
    if (plain.length >= 1 && red.length >= 1) {
        options.push([plain[0]!, red[0]!]);
    }
    // if there's at least 2 reds, push [red, red] (by local rules)
    if (red.length >= 2) {
        options.push([red[0]!, red[1]!]);
    }
    return options;
}

export function openKanOptions(hand: readonly Tile[], tile: Tile): Tile[][] {
    const matches = hand.filter((t) => tileToIndex(t) === tileToIndex(tile));
    if (matches.length === 3) {
        return [sortHand(matches)];
    }
    return [];
}

// offset 1 from 4m is 5m: gives [], ["5m"], ["5mr"] or ["5m", "5mr"]
function neighbours(hand: readonly Tile[], tile: Tile, offset: number): Tile[] {
    const index = tileToIndex(tile) + offset;
    if (getSuitFromIndex(index) !== getSuitFromIndex(tileToIndex(tile))) {
        return [];
    }
    const found = hand.filter((t) => tileToIndex(t) === index);
    return [...new Set(found)]; // a Set drops duplicates
}

export function chiOptions(hand: readonly Tile[], tile: Tile): Tile[][] {
    if (isHonor(tile)) return [];
    const options: Tile[][] = [];
    for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]] as const) {
        const lows = neighbours(hand, tile, a);
        const highs = neighbours(hand, tile, b);
        // push [low, high] for every low in lows and every high in highs
        for (const low of lows) {
            for (const high of highs) {
                const left = [...hand];
                left.splice(left.indexOf(low), 1);
                left.splice(left.indexOf(high), 1);
                const forbidden = forbiddenDiscards({ type: "chi", called: tile, consumed: [low, high], from: 0 });
                if (left.some((t) => !forbidden.includes(t))) {
                    options.push([low, high]);
                }
            }
        }
    }
    return options;
}

// 4 -> ["5m", "5mr"], 0 -> ["1m"]
function bothVersions(index: number): Tile[] {
    const tile = indexToTile(index);
    return tile[0] === "5" ? [tile, `${tile}r` as Tile] : [tile];
}

export function forbiddenDiscards(meld: Meld): Tile[] {

    if (meld.type === "closedKan") return [];

    const called = tileToIndex(meld.called);
    const indexes = [called]; // always forbidden, pon or chi

    if (meld.type === "chi") {
        const low = tileToIndex(meld.consumed[0]!);
        const high = tileToIndex(meld.consumed[1]!);
        if (called < low && called % 9 <= 5) {
            indexes.push(called + 3);
        }
        if (called > high && called % 9 >= 3) {
            indexes.push(called - 3);
        }
    }
    return indexes.flatMap(bothVersions);
}

export function meldTiles(meld: Meld): Tile[] {
    if (meld.type === "closedKan") return meld.consumed;
    return [meld.called, ...meld.consumed];
}

// every hand tile that fits one of the pons
export function addedKanOptions(hand: readonly Tile[], melds: readonly Meld[]): Tile[] {
    return hand.filter((tile) => 
        melds.some((meld) => meld.type === "pon" && tileToIndex(meld.called) === tileToIndex(tile))
    );
}

export function closedKanOptions(hand: readonly Tile[]): Tile[][] {
    const options: Tile[][] = [];
    for (const kind of TILE_KINDS) {
        const matches = hand.filter((t) => tileToIndex(t) === tileToIndex(kind));
        if (matches.length === 4) {
            options.push(sortHand(matches));
        }
    }
    return options;
}
