import { type Tile, getSuit, isRed, HONORS } from "./tiles.js";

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
            if (isRed(tile)) {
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

export function parseHand(handString: string): Tile[] {
    const hand: Tile[] = [];
    let currentNumbers: string[] = [];

    for (const char of handString) {
        if (char === " ") { continue; }
        if (char === "m" || char === "p" || char === "s") {
            // All stored numbers are for this suit
            for (const number of currentNumbers) {
                if (number === "0") {
                    hand.push(`5${char}r` as Tile);
                } else {
                    hand.push(`${number}${char}` as Tile);
                }
            }
            currentNumbers = [];
        } else {
            if (HONORS.includes(char as Tile)) {
                if (currentNumbers.length > 0) {
                    throw new Error(`Numbers without a suit before ${char}: ${currentNumbers.join("")}`);
                }
                hand.push(char as Tile);
            } else if (/[0-9]/.test(char)) {
                currentNumbers.push(char);
            } else {
                throw new Error(`Invalid character in hand string: ${char}`);
            }
        }

    }

    if (currentNumbers.length > 0) {
        throw new Error(`Numbers without a suit at the end of hand string: ${currentNumbers.join("")}`);
    }

    return hand;

}

export function removeOneTile(hand: readonly Tile[], tile: Tile): Tile[] {
    const index = hand.indexOf(tile);
    if (index === -1) {
        throw new Error(`Tile ${tile} not found in hand`);
    }
    return [...hand.slice(0, index), ...hand.slice(index + 1)];
}
