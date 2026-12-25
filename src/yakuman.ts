import { meldSet, Yaku, type Win } from "./yaku.js"
import { HandSplit } from "./split.js"
import { HONORS, TERMINALS } from "./tiles.js"
import { meldTiles } from "./calls.js";
import { countTiles, isThirteenOrphans, tileToIndex } from "./win.js";


export function yakumanOf(win: Win, split: HandSplit | null): Yaku[] {
    const yakuman: Yaku[] = [];
    const wholeHand = [...win.hand, ...win.melds.flatMap((meld) => meldTiles(meld))];
    // From the tiles
    // 字一色
    if (wholeHand.every((tile) => HONORS.includes(tile))) {
        yakuman.push({ name: "tsuuiisou", han: 13 });
    }
    // 清老頭
    if (wholeHand.every((tile) => TERMINALS.includes(tile))) {
        yakuman.push({ name: "chinroutou", han: 13 });
    }
    // 緑一色
    if (wholeHand.every((tile) => ["2s", "3s", "4s", "6s", "8s", "F"].includes(tile))) {
        yakuman.push({ name: "ryuuiisou", han: 13 });
    }
    // From the sets
    const handAsIndexes = countTiles(wholeHand);
    if (split) {
        const allSets = [...split.sets, ...win.melds.map((meld) => meldSet(meld))];
        // 大三元
        if (handAsIndexes[tileToIndex("F")]! >= 3 && handAsIndexes[tileToIndex("P")]! >= 3 && handAsIndexes[tileToIndex("C")]! >= 3) {
            yakuman.push({ name: "daisangen", han: 13 });
        }
        // 
    }
    else {
        if (isThirteenOrphans(wholeHand)) {
            let handWithoutWinningTile = [...handAsIndexes];
            handWithoutWinningTile[tileToIndex(win.winningTile)]!--;
            if (handWithoutWinningTile.every((count) => count <= 1)) {
                yakuman.push({ name: "kokushi", han: 26 });
            }
            else {
                yakuman.push({ name: "kokushi", han: 13 });
            }
        }
    }

    return yakuman;
}
