import { type Tile, getSuit } from "./tiles.js";

function tileValueForSort(tile: Tile): number {
    if (getSuit(tile) === "m") {
        if (tile === "5mr") {
            return 5.5;
        } else {
            return Number(tile[0]);
        }
    }
    if (getSuit(tile) === "p") {
        if (tile === "5pr") {
            return 15.5;
        } else {
            return Number(tile[0]) + 10;
        }
    }
    if (getSuit(tile) === "s") {
        if (tile === "5sr") {
            return 25.5;
        } else {
            return Number(tile[0]) + 20;
        }
    }
    else {
        if (tile === "E") {
            return 30;
        } else if (tile === "S") {
            return 31;
        } else if (tile === "W") {
            return 32;
        }
        else if (tile === "N") {
            return 33;
        }
        else if (tile === "P") {
            return 34;
        }
        else if (tile === "F") {
            return 35;
        }
        else if (tile === "C") {
            return 36;
        }
        else {
            throw new Error(`Unknown tile: ${tile}`);
        }
    }
}

export function sortHand(hand: readonly Tile[]): Tile[] {
    return hand.toSorted((a, b) => { return tileValueForSort(a) - tileValueForSort(b);})
}

export function formatHand(hand: readonly Tile[]): string {
    const sortedHand = sortHand(hand);
    const suits: { [key: string]: string } = { "m": "", "p": "", "s": "", "honor": "" };
    for (const tile of sortedHand) {
        const suit = getSuit(tile);
        if (suit === "honor") {
            suits[suit] += tile;
        } else {
            if (tile[0] === "5" && tile[1] === suit && tile.length === 3) {
                suits[suit] += "0";
            } else {
                suits[suit] += tile[0]!;
            }
        }
    }
    let result = "";
    for (const suit of ["m", "p", "s"]) {
        if (suits[suit]) {
            result += suits[suit] + suit + " ";
        }
    }
    result += suits["honor"];
    return result.trim();
}