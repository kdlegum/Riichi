import { allTiles, type Tile } from "./tiles.js";
import { shuffle } from "./shuffle.js";
import { createRng } from "./rng.js";

export function buildWall(seed: number): Tile[] {
    const tiles = allTiles();
    const rng = createRng(seed);
    return shuffle(tiles, rng);
}