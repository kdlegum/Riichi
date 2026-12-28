import { STANDARD_TABLE } from "./rules.js";

export type Tile = "1m" | "2m" | "3m" | "4m" | "5m" | "5mr" | "6m" | "7m" | "8m" | "9m" |
  "1p" | "2p" | "3p" | "4p" | "5p" | "5pr" | "6p" | "7p" | "8p" | "9p" |
  "1s" | "2s" | "3s" | "4s" | "5s" | "5sr" | "6s" | "7s" | "8s" | "9s" |
  "E" | "S" | "W" | "N" |
  "P" | // white dragon
  "F" | // green dragon
  "C";  // red dragon

export const HONORS: readonly Tile[] = ["E", "S", "W", "N", "P", "F", "C"];

export const YAOCHUUHAI: readonly Tile[] = [
  "1m", "9m", "1p", "9p", "1s", "9s",
  "E", "S", "W", "N",
  "P", "F", "C"
];

export const CHUNCHANPAI: readonly Tile[] = [
    "2m", "3m", "4m", "5m", "6m", "7m", "8m",
    "2p", "3p", "4p", "5p", "6p", "7p", "8p",
    "2s", "3s", "4s", "5s", "6s", "7s", "8s"
];

export const TERMINALS: readonly Tile[] = [
    "1m", "9m", "1p", "9p", "1s", "9s"
];

// One of each of the 34 kinds of tile (no red fives), in sortHand order.
export const TILE_KINDS: readonly Tile[] = [
    "1m", "2m", "3m", "4m", "5m", "6m", "7m", "8m", "9m",
    "1p", "2p", "3p", "4p", "5p", "6p", "7p", "8p", "9p",
    "1s", "2s", "3s", "4s", "5s", "6s", "7s", "8s", "9s",
    "E", "S", "W", "N", "P", "F", "C",
];

export function allTiles(redFives: number=STANDARD_TABLE.redFives): Tile[] {
    const nonRedNumbers: Tile[] = [
        "1m", "2m", "3m", "4m", "6m", "7m", "8m", "9m",
        "1p", "2p", "3p", "4p", "6p", "7p", "8p", "9p",
        "1s", "2s", "3s", "4s", "6s", "7s", "8s", "9s",
    ];

    const nonReds: Tile[] = nonRedNumbers.concat(HONORS);

    const fives: Tile[] = [];
    for (const suit of ["m", "p", "s"] as const) {
        for (let i = 0; i < 4 - redFives; i++) { fives.push(`5${suit}`) };
        for (let i = 0; i < redFives; i++) { fives.push(`5${suit}r`) };
    }
    return nonReds.concat(nonReds).concat(nonReds).concat(nonReds).concat(fives);
    
}

export function isHonor(tile: Tile): boolean {
    return HONORS.includes(tile);
}

export function isRed(tile: Tile): boolean {
    return ["5mr", "5pr", "5sr"].includes(tile);
}

export function isTerminal(tile: Tile): boolean {
    return ["1m", "9m", "1p", "9p", "1s", "9s"].includes(tile);
}

export function getSuit(tile: Tile): "m" | "p" | "s" | "honor" {
    switch (tile[1]) {
        case "m":
            return "m";
        case "p":
            return "p";
        case "s":
            return "s";
        default:
            return "honor";
    }
}