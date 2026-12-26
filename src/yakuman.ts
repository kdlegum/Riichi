import { meldTiles } from "./calls.js";
import { isOpen } from "./riichi.js";
import type { HandSplit } from "./split.js";
import { HONORS, TERMINALS } from "./tiles.js";
import { countTiles, isThirteenOrphans, tileToIndex } from "./win.js";
import { countConcealedTriplets, countKans, type Win, type Yaku } from "./yaku.js";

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
        // 大三元
        if (handAsIndexes[tileToIndex("F")]! >= 3 && handAsIndexes[tileToIndex("P")]! >= 3 && handAsIndexes[tileToIndex("C")]! >= 3) {
            yakuman.push({ name: "daisangen", han: 13 });
        }
        // 小四喜, 大四喜
        const windsInHand = [handAsIndexes[tileToIndex("S")]!, handAsIndexes[tileToIndex("W")]!, handAsIndexes[tileToIndex("N")]!, handAsIndexes[tileToIndex("E")]!];
        if (windsInHand.filter((count) => count >= 3).length === 3 && windsInHand.filter((count) => count >= 2).length === 4) {
            yakuman.push({ name: "shousuushii", han: 13 });
        }
        else if (windsInHand.filter((count) => count >= 3).length === 4) {
            yakuman.push({ name: "daisuushii", han: 26 });
        }
        // 四槓子
        if (countKans(win.melds) === 4) {
            yakuman.push({ name: "suukantsu", han: 13 });
        }
        if (!isOpen(win.melds)) {
            // 四暗刻
            if (countConcealedTriplets(win, split) === 4) {
                if (tileToIndex(split.pair) === tileToIndex(win.winningTile)) {
                    yakuman.push({ name: "suuankou", han: 26 });
                }
                else {
                    yakuman.push({ name: "suuankou", han: 13 });
                }
            }
            // 九蓮宝燈
            const pattern = [3, 1, 1, 1, 1, 1, 1, 1, 3];
            const withoutWinningTile = [...handAsIndexes];
            withoutWinningTile[tileToIndex(win.winningTile)]!--;
            for (const start of win.melds.length === 0 ? [0, 9, 18] : []) {
                if (pattern.every((needed, i) => handAsIndexes[start + i]! >= needed)) {
                    const allNineWaits = pattern.every((needed, i) => withoutWinningTile[start + i]! === needed);
                    yakuman.push({ name: "chuuren", han: allNineWaits ? 26 : 13 });
                }
            }
        }
    }
    else {
        // 国士無双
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
