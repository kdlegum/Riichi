import { type Tile } from "./tiles.js"
import { type Meld } from "./calls.js"
import { isOpen } from "./riichi.js"
import { countTiles, getSuitFromIndex, indexToTile, tileToIndex } from "./win.js";
import { CHUNCHANPAI, YAOCHUUHAI, TERMINALS, HONORS } from "./tiles.js"
import { meldTiles } from "./calls.js"
import { HandSet, HandSplit } from "./split.js";

export type Win = {
    hand: Tile[];
    melds: Meld[];
};

export type Yaku = {
    name: YakuName,
    han: number
}

export type YakuName = "tanyao" 
                     | "honroutou" 
                     | "honitsu" 
                     | "chinitsu"
                     | "iipeikou"
                     | "ryanpeikou"
                     | "sanshoku"
                     | "ittsuu"
                     | "toitoi"
                     | "sanshokuDoukou";

const CHUNCHANPAI_AS_INDEXES = CHUNCHANPAI.map((tile) => tileToIndex(tile));
const YAOCHUUHAI_AS_INDEXES = YAOCHUUHAI.map((tile) => tileToIndex(tile));
const TERMINALS_AS_INDEXES = TERMINALS.map((tile) => tileToIndex(tile));
const HONORS_AS_INDEXES = HONORS.map((tile) => tileToIndex(tile));

export function meldSet(meld: Meld): HandSet {
    const meldAsIndexes: number[] = meldTiles(meld).map((tile) => tileToIndex(tile));
    if (meld.type === "chi") {
        return { type: "run", tile: indexToTile(Math.min(...meldAsIndexes)) }
    }
    else {
        return { type: "triplet", tile: indexToTile(Math.min(...meldAsIndexes)) }
    }
}

export function tileYaku(win: Win) : Yaku[] {
    const Yaku: Yaku[] = [];
    const closedHandAsIndexes = win.hand.map((tile) => tileToIndex(tile));
    const meldTilesAsIndexes = win.melds.flatMap((meld) => meldTiles(meld).map((tile) => tileToIndex(tile)));
    const handAsIndexes = [...closedHandAsIndexes, ...meldTilesAsIndexes];

    // Tanyao
    const isTanyao: boolean = !handAsIndexes.some((tile) => !CHUNCHANPAI_AS_INDEXES.includes(tile));
    if (isTanyao) {
        Yaku.push({ name: "tanyao", han: 1 });
    }
    // Honroutou
    const isHonroutou: boolean = handAsIndexes.every((tile) => YAOCHUUHAI_AS_INDEXES.includes(tile))
                                && handAsIndexes.some((tile) => TERMINALS_AS_INDEXES.includes(tile))
                                && handAsIndexes.some((tile) => HONORS_AS_INDEXES.includes(tile));
    if (isHonroutou) {
        Yaku.push({ name: "honroutou", han: 2 });
    }
    // Honitsu
    const firstNumber = handAsIndexes.find((tile) => !HONORS_AS_INDEXES.includes(tile));
    const isHonitsu: boolean = handAsIndexes.some((tile) => HONORS_AS_INDEXES.includes(tile))
                            && handAsIndexes.some((tile) => !HONORS_AS_INDEXES.includes(tile))
                            && handAsIndexes.every((tile) => HONORS_AS_INDEXES.includes(tile) || getSuitFromIndex(tile) === getSuitFromIndex(firstNumber!));
    if (isHonitsu) {
        Yaku.push(isOpen(win.melds) ? { name: "honitsu", han: 2 } : { name: "honitsu", han: 3 });
    }
    // Chinitsu
    const isChinitsu: boolean = handAsIndexes.some((tile) => !HONORS_AS_INDEXES.includes(tile))
                                && handAsIndexes.every((tile) => getSuitFromIndex(tile) === getSuitFromIndex(firstNumber!));

    if (isChinitsu) {
        Yaku.push(isOpen(win.melds) ? { name: "chinitsu", han: 5 } : { name: "chinitsu", han: 6 });
    }

    return Yaku;
}

export function setYaku(win: Win, split: HandSplit) : Yaku[] {
    const allSets = [...split.sets, ...win.melds.map((meld) => meldSet(meld))];
    const yakus: Yaku[] = [];
    const runCounts = countTiles(allSets.filter((set) => set.type === "run").map((set) => set.tile));
    const tripletCounts = countTiles(allSets.filter((set) => set.type === "triplet").map((set) => set.tile));
    // 一盃口と二盃口
    const numPairs = runCounts.map((count) => Math.floor(count / 2)).reduce((a, b) => a + b, 0);
    if (numPairs === 1 && !isOpen(win.melds)) {
        yakus.push({ name: "iipeikou", han: 1 });
    }
    if (numPairs === 2 && !isOpen(win.melds)) {
        yakus.push({ name: "ryanpeikou", han: 3 });
    }
    // 対々和
    const numTriplets = tripletCounts.reduce((a, b) => a + b, 0);
    if (numTriplets === 4) {
        yakus.push({ name: "toitoi", han: 2 });
    }
    // 一気通貫
    if ((runCounts[0]! >= 1 && runCounts[3]! >= 1 && runCounts[6]! >= 1)
        || (runCounts[9]! >= 1 && runCounts[12]! >= 1 && runCounts[15]! >= 1)
        || (runCounts[18]! >= 1 && runCounts[21]! >= 1 && runCounts[24]! >= 1)
    ) {
        yakus.push(isOpen(win.melds) ? { name: "ittsuu", han: 1 } : { name: "ittsuu", han: 2 });
    }
    // 三色同順
    const isSanshoku = [0, 1, 2, 3, 4, 5, 6].some((i) => runCounts[i]! >= 1 && runCounts[i + 9]! >= 1 && runCounts[i + 18]! >= 1);
    if (isSanshoku) {
        yakus.push({ name: "sanshoku", han: isOpen(win.melds) ? 1 : 2 });
    }
    // 三色同刻
    const isSanshokuDoukou = [0, 1, 2, 3, 4, 5, 6, 7, 8].some((i) => tripletCounts[i]! >= 1 && tripletCounts[i + 9]! >= 1 && tripletCounts[i + 18]! >= 1);
    if (isSanshokuDoukou) {
        yakus.push({ name: "sanshokuDoukou", han: 2 });
    }

    return yakus;
}