import { allTiles, type Tile } from "./tiles.js";
import { shuffle } from "./shuffle.js";
import { createRng } from "./rng.js";
import { STANDARD_TABLE } from "./rules.js";

export function buildWall(seed: number, redFives: number=STANDARD_TABLE.redFives): Tile[] {
    const tiles = allTiles(redFives);
    const rng = createRng(seed);
    return shuffle(tiles, rng);
}