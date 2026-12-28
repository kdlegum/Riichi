import { type Yaku, type Win, countAnko, countKans } from "./yaku.js"
import { HandSplit } from "./split.js"
import { getSuit, HONORS, TERMINALS } from "./tiles.js"
import { meldTiles } from "./calls.js";
import { countTiles, isSevenPairs, isThirteenOrphans, tileToIndex } from "./win.js";
import { isOpen } from "./riichi.js";


export function yakumanOf(win: Win, split: HandSplit | null): Yaku[] {
    const yakuman: Yaku[] = [];
    const wholeHand = [...win.hand, ...win.melds.flatMap((meld) => meldTiles(meld))];
    // From the tiles
    // 字一色, 大七星
    if (wholeHand.every((tile) => HONORS.includes(tile))) {
        if (isSevenPairs(win.hand)) {
            yakuman.push({ name: "daishichisei", han: 26 })
        }
        else {
            yakuman.push({ name: "tsuuiisou", han: 13 });
        }
    }
    // 清老頭
    if (wholeHand.every((tile) => TERMINALS.includes(tile))) {
        yakuman.push({ name: "chinroutou", han: 13 });
    }
    // 緑一色
    if (wholeHand.every((tile) => ["2s", "3s", "4s", "6s", "8s", "F"].includes(tile))) {
        yakuman.push({ name: "ryuuiisou", han: 13 });
    }
    // 紅孔雀　（ローカル）
    if (wholeHand.every((tile) => ["1s", "5s", "5sr", "7s", "9s", "C"].includes(tile))) {
        yakuman.push({ name: "benikujaku", han: 13})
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
        const kanCount = countKans(win);
        if (kanCount === 4) {
            yakuman.push({ name: "suukantsu", han: 13 });
        }
        if (!isOpen(win.melds)) {
            // 四暗刻
            const ankoCount = countAnko(win, split);
            if (ankoCount === 4) {
                if (tileToIndex(split.pair) === tileToIndex(win.winningTile)) {
                    yakuman.push({ name: "suuankouTanki", han: 26 });
                }
                else {
                    yakuman.push({ name: "suuankou", han: 13 });
                }
            }
            // 九蓮宝燈
            let isChuuren: boolean = true;
            const handSuit = getSuit(win.hand[0]!)
            let offset: number;
            switch (handSuit) {
                case "m":
                    offset = 0;
                    break;
                case "p":
                    offset = 9;
                    break;
                case "s":
                    offset = 18;
                    break;
                case "honor":
                    isChuuren = false
                    break;
            }
            if (win.melds.length > 0) {
                isChuuren = false;
            }
            const pattern = [3, 1, 1, 1, 1, 1, 1, 1, 3];
            const suitCounts = handAsIndexes.slice(offset!, offset! + 9);

            isChuuren = pattern.every((needed, i) => suitCounts[i]! >= needed) ? isChuuren : false;

            if (isChuuren) {
                let handWithoutWinningTile = [...handAsIndexes];
                handWithoutWinningTile[tileToIndex(win.winningTile)]!--;
                const suitCountsHandWithout = handWithoutWinningTile.slice(offset!, offset! + 9);
                if (pattern.every((needed, i) => suitCountsHandWithout[i]! === needed)) {
                    yakuman.push({ name: "junseiChuuren", han: 26 });
                }
                else {
                    yakuman.push({ name: "chuuren", han: 13 });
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
                yakuman.push({ name: "kokushi13", han: 26 });
            }
            else {
                yakuman.push({ name: "kokushi", han: 13 });
            }
        }
    }
    // 大数隣、大竹林、大車輪
    if (isSevenPairs(wholeHand)) {
        if ([1, 2, 3, 4, 5, 6, 7].every((i) => handAsIndexes[i] === 2)) {
            yakuman.push({ name: "daisuurin", han: 13 });
        }
        else if ([10, 11, 12, 13, 14, 15, 16].every((i) => handAsIndexes[i] === 2)) {
            yakuman.push({ name: "daisharin", han: 13 });
        }
        else if ([19, 20, 21, 22, 23, 24, 25].every((i) => handAsIndexes[i] === 2)) {
            yakuman.push({ name: "daichikurin", han: 13 });
        }
    }

    yakuman.push(...win.roundYakuman ?? []);

    return yakuman;
}
