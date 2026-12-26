import { meldTiles, type Meld } from "./calls.js";
import { isOpen } from "./riichi.js";
import { splitHand, type HandSet, type HandSplit } from "./split.js";
import { CHUNCHANPAI, getSuit, HONORS, isHonor, isTerminal, YAOCHUUHAI, type Tile } from "./tiles.js";
import { countTiles, indexToTile, isSevenPairs, isThirteenOrphans, tileToIndex } from "./win.js";
import { yakumanOf } from "./yakuman.js";

export type Win = {
    hand: Tile[];
    melds: Meld[];
    seatWind: Tile;
    roundWind: Tile;
    winningTile: Tile;
    tsumo: boolean;
};

export type Yaku = {
    name: YakuName,
    han: number
}

export type Reading = { split: HandSplit | null; yaku: Yaku[] };

export type YakuName = "tanyao" 
                     | "honroutou" 
                     | "honitsu" 
                     | "chinitsu"
                     | "iipeikou"
                     | "ryanpeikou"
                     | "sanshoku"
                     | "ittsuu"
                     | "toitoi"
                     | "sanshokuDoukou"
                     | "chun"
                     | "haku"
                     | "hatsu"
                     | "seatWind"
                     | "roundWind"
                     | "shousangen"
                     | "sankantsu"
                     | "chanta"
                     | "junchan"
                     | "tsumo"
                     | "pinfu"
                     | "sanankou"
                     | "chiitoitsu"
                     | "tsuuiisou"
                     | "chinroutou"
                     | "ryuuiisou"
                     | "daisangen"
                     | "shousuushii"
                     | "daisuushii"
                     | "suukantsu"
                     | "suuankou"
                     | "kokushi"
                     | "chuuren";

export function meldSet(meld: Meld): HandSet {
    const meldAsIndexes: number[] = meldTiles(meld).map((tile) => tileToIndex(tile));
    if (meld.type === "chi") {
        return { type: "run", tile: indexToTile(Math.min(...meldAsIndexes)) }
    }
    else {
        return { type: "triplet", tile: indexToTile(Math.min(...meldAsIndexes)) }
    }
}

export function tileYaku(win: Win): Yaku[] {
    const yakus: Yaku[] = [];
    const wholeHand = [...win.hand, ...win.melds.flatMap(meldTiles)];
    const hasHonor = wholeHand.some(isHonor);
    const hasTerminal = wholeHand.some(isTerminal);
    const numbers = wholeHand.filter((tile) => !isHonor(tile));
    const isOneSuit = numbers.length > 0 && numbers.every((tile) => getSuit(tile) === getSuit(numbers[0]!));

    // 断么九
    if (!hasHonor && !hasTerminal) {
        yakus.push({ name: "tanyao", han: 1 });
    }
    // 混老頭
    if (hasHonor && hasTerminal && numbers.every(isTerminal)) {
        yakus.push({ name: "honroutou", han: 2 });
    }
    // 混一色
    if (isOneSuit && hasHonor) {
        yakus.push({ name: "honitsu", han: isOpen(win.melds) ? 2 : 3 });
    }
    // 清一色
    if (isOneSuit && !hasHonor) {
        yakus.push({ name: "chinitsu", han: isOpen(win.melds) ? 5 : 6 });
    }
    // 門前清自摸和
    if (win.tsumo && !isOpen(win.melds)) {
        yakus.push({ name: "tsumo", han: 1 });
    }
    return yakus;
}

// does this set have a terminal or honour in it?
function touchesEdge(set: HandSet): boolean {
    if (set.type === "triplet") {
        return YAOCHUUHAI.includes(set.tile);
    }
    else {
        return set.tile === "1m" || set.tile === "1p" || set.tile === "1s" || set.tile === "7m" || set.tile === "7p" || set.tile === "7s";
    }
}

function isTileInRun(tile: Tile, run: HandSet): boolean {
    if (run.type !== "run") return false;
    const tileIndex = tileToIndex(run.tile);
    return tileToIndex(tile) === tileIndex 
        || tileToIndex(tile) === tileIndex + 1 
        || tileToIndex(tile) === tileIndex + 2;
}

export function countKans(melds: readonly Meld[]): number {
    return melds.filter((meld) => meld.type !== "pon" && meld.type !== "chi").length;
}

// Closed kans count. A triplet finished by a ron doesn't, unless the tile could have finished a run.
export function countConcealedTriplets(win: Win, split: HandSplit): number {
    const triplets = split.sets.filter((set) => set.type === "triplet");
    const closedKans = win.melds.filter((meld) => meld.type === "closedKan");
    const inTriplet = triplets.some((set) => tileToIndex(set.tile) === tileToIndex(win.winningTile));
    const inRun = split.sets.some((set) => isTileInRun(win.winningTile, set));
    const finishedByRon = !win.tsumo && inTriplet && !inRun;
    return triplets.length + closedKans.length - (finishedByRon ? 1 : 0);
}

// could this run have been finished by the winning tile, with a two-sided wait?
function isTwoSided(set: HandSet, winningTile: Tile): boolean {
    const start = tileToIndex(set.tile);
    const won = tileToIndex(winningTile);

    if (won === start) {
        // won on the first tile: 34s in hand, 2s wins
        return start % 9 !== 6; // 789 is the exception
    }

    if (won === start + 2) {
        // won on the last tile: 34s in hand, 5s wins
        return start % 9 !== 0; // 123 is the exception
    }

    return false; // the middle tile, or not in this run at all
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
    // 役牌
    if (tripletCounts[tileToIndex("C")]! >= 1) {
        yakus.push({ name: "chun", han: 1 });
    }
    if (tripletCounts[tileToIndex("P")]! >= 1) {
        yakus.push({ name: "haku", han: 1 });
    }
    if (tripletCounts[tileToIndex("F")]! >= 1) {
        yakus.push({ name: "hatsu", han: 1 });
    }
    if (tripletCounts[tileToIndex(win.seatWind)]! >= 1) {
        yakus.push({ name: "seatWind", han: 1 });
    }
    if (tripletCounts[tileToIndex(win.roundWind)]! >= 1) {
        yakus.push({ name: "roundWind", han: 1 });
    }
    // 小三元
    const dragonCount = tripletCounts[tileToIndex("C")]! + tripletCounts[tileToIndex("P")]! + tripletCounts[tileToIndex("F")]!;
    if (dragonCount === 2 && ["C", "P", "F"].includes(split.pair)) {
        yakus.push({ name: "shousangen", han: 2 });
    }
    // 三槓子
    if (countKans(win.melds) === 3) {
        yakus.push({ name: "sankantsu", han: 2 });
    }
    // 混全帯么九、純全帯么九
    let isChanta: boolean = true;
    let isJunchan: boolean = true;

    if (CHUNCHANPAI.includes(split.pair)) {
        [isChanta, isJunchan] = [false, false];
    }
    if (HONORS.includes(split.pair)) {
        isJunchan = false;
    }

    if (!(allSets.every((set) => touchesEdge(set)))) {
        isChanta = false;
        isJunchan = false;
    }
    if (allSets.some((set) => HONORS.includes(set.tile))) {
        isJunchan = false;
    }

    if(!(allSets.some((set) => set.type === "run"))) {
        [isChanta, isJunchan] = [false, false];
    }

    if (isJunchan) {
        yakus.push({ name: "junchan", han: isOpen(win.melds) ? 2 : 3 });

    }

    if (isChanta && !isJunchan) {
        yakus.push({ name: "chanta", han: isOpen(win.melds) ? 1 : 2 });
    }
    // 三暗刻
    if (countConcealedTriplets(win, split) === 3) {
        yakus.push({ name: "sanankou", han: 2 });
    }
    // 平和
    let isPinfu: boolean = true;
    if (win.melds.length>0) {
        isPinfu = false;
    }
    if (split.sets.some((set) => set.type === "triplet")) {
        isPinfu = false;
    }
    if (["P", "F", "C", win.seatWind, win.roundWind].includes(split.pair)) {
        isPinfu = false;
    }
    if (!split.sets.some((set) => isTwoSided(set, win.winningTile))) {
        isPinfu = false;
    }
    if (isPinfu) {
        yakus.push({ name: "pinfu", han: 1 });
    }

    return yakus;
}

export function winReadings(win: Win): Reading[] {
    const readings: Reading[] = [];
    for (const split of splitHand(win.hand, win.melds.length)) {
        const yakuman = yakumanOf(win, split);
        readings.push({ split, yaku: yakuman.length > 0 ? yakuman : [...tileYaku(win), ...setYaku(win, split)] });
    }
    if (isSevenPairs(win.hand)) {
        const yakuman = yakumanOf(win, null);
        readings.push({ split: null, yaku: yakuman.length > 0 ? yakuman : [{ name: "chiitoitsu", han: 2 }, ...tileYaku(win)] });
    }
    if (isThirteenOrphans(win.hand)) {
        readings.push({ split: null, yaku: yakumanOf(win, null) });
    }
    return readings;
}
