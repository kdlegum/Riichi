import { type Tile } from "./tiles.js"
import { type Meld } from "./calls.js"
import { isOpen } from "./riichi.js"
import { getSuitFromIndex, tileToIndex } from "./win.js";
import { CHUNCHANPAI, YAOCHUUHAI, TERMINALS, HONORS } from "./tiles.js"
import { meldTiles } from "./calls.js"

export type Win = {
    hand: Tile[];
    melds: Meld[];
};

export type Yaku = {
    name: YakuName,
    han: number
}

export type YakuName = "tanyao" | "honroutou" | "honitsu" | "chinitsu";

const CHUNCHANPAI_AS_INDEXES = CHUNCHANPAI.map((tile) => tileToIndex(tile));
const YAOCHUUHAI_AS_INDEXES = YAOCHUUHAI.map((tile) => tileToIndex(tile));
const TERMINALS_AS_INDEXES = TERMINALS.map((tile) => tileToIndex(tile));
const HONORS_AS_INDEXES = HONORS.map((tile) => tileToIndex(tile));

function honorsOfHand(hand: Tile[]): Tile[] {
    return hand.filter((tile) => HONORS.includes(tile));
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