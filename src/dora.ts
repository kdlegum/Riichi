import { isHonor } from "./tiles.js"
import { Tile } from "./tiles.js";
import { indexToTile, tileToIndex } from "./win.js";

export function doraFromIndicator(indicator: Tile) : Tile {
        switch (indicator) {
            case ("9m"): return "1m";
            case ("9p"): return "1p";
            case ("9s"): return "1s";
            case ("N"): return "E";
            case ("C"): return "P";
            default: 
                return indexToTile(tileToIndex(indicator) + 1)
        }
}

export function countDora(tiles: readonly Tile[], indicators: readonly Tile[]) {
    const doraTiles: Tile[] = indicators.map((tile) => doraFromIndicator(tile));
    const tilesAsIndexes: number[] = tiles.map((tile) => tileToIndex(tile));
    let count = 0;
    for (const doraTile of doraTiles) {
        let doraTileIndex = tileToIndex(doraTile);
        for (const tile of tilesAsIndexes) {
            if (tile === doraTileIndex) {
                count++;
            }
        }
    }
    return count;
}