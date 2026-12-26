import { meldSet, Yaku, type Win, isTileInRun} from "./yaku.js"
import { HandSplit } from "./split.js"
import { getSuit, HONORS, TERMINALS } from "./tiles.js"
import { meldTiles } from "./calls.js";
import { countTiles, getSuitFromIndex, isThirteenOrphans, tileToIndex } from "./win.js";
import { isOpen } from "./riichi.js";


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
        // 小四喜, 大四喜
        const windsInHand = [handAsIndexes[tileToIndex("S")]!, handAsIndexes[tileToIndex("W")]!, handAsIndexes[tileToIndex("N")]!, handAsIndexes[tileToIndex("E")]!];
        if (windsInHand.filter((count) => count >= 3).length === 3 && windsInHand.filter((count) => count >= 2).length === 4) {
            yakuman.push({ name: "shousuushii", han: 13 });
        }
        else if (windsInHand.filter((count) => count >= 3).length === 4) {
            yakuman.push({ name: "daisuushii", han: 26 });
        }
        // 四槓子
        const kanCount = win.melds.filter((meld) => meld.type === "addedKan" || meld.type === "closedKan" || meld.type === "openKan").length;
        if (kanCount === 4) {
            yakuman.push({ name: "suukantsu", han: 13 });
        }
        if (!isOpen(win.melds)) {
            // 四暗刻
            let ankoCount = split.sets.filter((set) => set.type==="triplet").length + win.melds.filter((meld) => meld.type==="closedKan").length;
            if (!win.tsumo) {
                if (!(split.sets.some((set) => isTileInRun(win.winningTile, set))) && split.sets.some((set) => set.type === "triplet" && tileToIndex(set.tile) === tileToIndex(win.winningTile))) {
                    ankoCount -= 1;
                }
            }
            if (ankoCount === 4) {
                if (tileToIndex(split.pair) === tileToIndex(win.winningTile)) {
                    yakuman.push({ name: "suuankou", han: 26 });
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
                    yakuman.push({ name: "chuuren", han: 26 });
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
                yakuman.push({ name: "kokushi", han: 26 });
            }
            else {
                yakuman.push({ name: "kokushi", han: 13 });
            }
        }
    }

    return yakuman;
}
