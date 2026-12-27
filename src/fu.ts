
import { isOpen } from "./riichi.js";
import { countTiles, tileToIndex, indexToTile } from "./win.js";
import { type Reading, type Win, isTwoSided, meldSet, isTileInRun } from "./yaku.js"
import { YAOCHUUHAI } from "./tiles.js"

export function countFu(win: Win, reading: Reading): number {
    let fu: number = 20;
    if (!isOpen(win.melds) && !win.tsumo) {
        fu += 10;
    }
    if (win.tsumo && reading.yaku.every((i) => i.name !== "pinfu")) {
        fu += 2;
    }
    if (reading.yaku.some((yaku) => yaku.name === "pinfu")) {
        return fu
    }
    if (reading.split) {
        if (["P", "F", "C"].includes(reading.split.pair)) {
            fu += 2;
        }
        if (win.seatWind === reading.split.pair) {
            fu += 2;
        }
        if (win.roundWind === reading.split.pair) {
            fu += 2;
        }
        if (tileToIndex(reading.split.pair) === tileToIndex(win.winningTile) || 
            reading.split.sets.some((set) => 
                set.type === "run" && [set.tile, indexToTile(tileToIndex(set.tile) + 1), indexToTile(tileToIndex(set.tile) + 2)].includes(win.winningTile) && !isTwoSided(set, win.winningTile)
            )) {
            fu += 2;
        }

        for (const set of reading.split.sets) {
            if (set.type === "triplet") {
                if (!(reading.split.sets.some((set) => isTileInRun(win.winningTile, set))) && tileToIndex(set.tile) === tileToIndex(win.winningTile) && !win.tsumo) {
                    YAOCHUUHAI.includes(set.tile) ? fu += 4 : fu += 2;
                }
                else {
                    YAOCHUUHAI.includes(set.tile) ? fu += 8 : fu += 4;
                }
            }
        }
        for (const meld of win.melds) {
            switch (meld.type) {
                case "pon": {YAOCHUUHAI.includes(meldSet(meld).tile) ? fu += 4 : fu += 2; break;}
                case "addedKan": {YAOCHUUHAI.includes(meldSet(meld).tile) ? fu += 16 : fu += 8; break;}
                case "openKan": {YAOCHUUHAI.includes(meldSet(meld).tile) ? fu += 16 : fu += 8; break;}
                case "closedKan": {YAOCHUUHAI.includes(meldSet(meld).tile) ? fu += 32 : fu += 16; break;}
            }
        }  
    }
    else {
        // Assumes that no other yaku than chiitoi (that is not a yakuman) has null split
        return 25;
    }
    return fu;
}

export function fuOf(win: Win, reading: Reading) {
    const baseFu = countFu(win, reading);
    if (baseFu === 25) {
        return 25;
    }
    // pinfu shape open ron counts as 30 fu
    if (baseFu === 20 && isOpen(win.melds)) {
        return 30;
    }

    return Math.ceil(baseFu / 10) * 10
}