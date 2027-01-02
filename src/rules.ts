import type { Yaku, YakuName } from "./yaku.js";

// What one yaku is worth at this table. A han of 0 means a hand like that can't have it,
// so `open: 0` is a yaku for closed hands only.
export type YakuRule = { on: boolean; closed: number; open: number };

export type YakuRules = Record<YakuName, YakuRule>;

// Mahjong Soul's normal rules. The extra yaku are in the list too, but switched off.
export const STANDARD_RULES: YakuRules = {
    // 1 han
    tsumo: { on: true, closed: 1, open: 0 },
    pinfu: { on: true, closed: 1, open: 0 },
    iipeikou: { on: true, closed: 1, open: 0 },
    tanyao: { on: true, closed: 1, open: 1 },
    haku: { on: true, closed: 1, open: 1 },
    hatsu: { on: true, closed: 1, open: 1 },
    chun: { on: true, closed: 1, open: 1 },
    seatWind: { on: true, closed: 1, open: 1 },
    roundWind: { on: true, closed: 1, open: 1 },
    // 2 han
    chiitoitsu: { on: true, closed: 2, open: 0 },
    sanshoku: { on: true, closed: 2, open: 1 },
    ittsuu: { on: true, closed: 2, open: 1 },
    chanta: { on: true, closed: 2, open: 1 },
    toitoi: { on: true, closed: 2, open: 2 },
    sanankou: { on: true, closed: 2, open: 2 },
    sankantsu: { on: true, closed: 2, open: 2 },
    sanshokuDoukou: { on: true, closed: 2, open: 2 },
    shousangen: { on: true, closed: 2, open: 2 },
    honroutou: { on: true, closed: 2, open: 2 },
    // 3 han and more
    ryanpeikou: { on: true, closed: 3, open: 0 },
    junchan: { on: true, closed: 3, open: 2 },
    honitsu: { on: true, closed: 3, open: 2 },
    chinitsu: { on: true, closed: 6, open: 5 },
    // yakuman
    tsuuiisou: { on: true, closed: 13, open: 13 },
    chinroutou: { on: true, closed: 13, open: 13 },
    ryuuiisou: { on: true, closed: 13, open: 13 },
    daisangen: { on: true, closed: 13, open: 13 },
    shousuushii: { on: true, closed: 13, open: 13 },
    suukantsu: { on: true, closed: 13, open: 13 },
    suuankou: { on: true, closed: 13, open: 0 },
    kokushi: { on: true, closed: 13, open: 0 },
    chuuren: { on: true, closed: 13, open: 0 },
    // double yakuman
    daisuushii: { on: true, closed: 26, open: 26 },
    suuankouTanki: { on: true, closed: 26, open: 0 },
    kokushi13: { on: true, closed: 26, open: 0 },
    junseiChuuren: { on: true, closed: 26, open: 0 },
    // extra yaku
    sanrenkou: { on: false, closed: 2, open: 2 }, // 三連刻
    benikujaku: { on: false, closed: 13, open: 13 }, // 紅孔雀
    daishichisei: { on: false, closed: 26, open: 0 }, // 大七星
    daisharin: { on: false, closed: 13, open: 0 }, // 大車輪
    daichikurin: { on: false, closed: 13, open: 0 }, // 大竹林
    daisuurin: { on: false, closed: 13, open: 0 }, // 大数隣
    // Round yaku
    riichi: { on: true, closed: 1, open: 0},
    chankan: {on: true, closed: 1, open: 1},
    haitei: {on: true, closed: 1, open: 1},
    houtei: {on: true, closed: 1, open: 1},
    rinshan: {on: true, closed: 1, open: 1},
    doubleRiichi: {on: true, closed: 2, open: 0},
    ippatsu: {on: true, closed: 1, open: 0},
    tsubamegaeshi: {on: false, closed: 1, open: 1},
    openRiichi: {on: false, closed: 1, open: 0},
    // Round yakuman
    tenhou: {on: true, closed: 13, open: 0},
    chiihou: {on: true, closed: 13, open: 0},
    renhou: {on: true, closed: 8, open: 0}
};

// What a hand gets instead if the yaku on the left is off.
export const FALLBACKS: Partial<Record<YakuName, YakuName>> = {
    ryanpeikou: "iipeikou",
    junchan: "chanta",
    chinitsu: "honitsu",
    suuankouTanki: "suuankou",
    kokushi13: "kokushi",
    junseiChuuren: "chuuren",
    daishichisei: "tsuuiisou",
    doubleRiichi: "riichi"
};

export type TableRules = {
    headBump: boolean,
    kiriageMangan: boolean,
    redFives: number,
    quadChiitoi: boolean,
    nagashiMangan: boolean,
    nineTerminals: boolean,
    fourWinds: boolean,
    fourRiichi: boolean,
    fourKans: boolean,
    startingPoints: number,
    honbaValue: number,
    length: "E" | "S",
    targetPoints: number,
    bust: boolean,
    uma: number[],
    maneman: boolean
}

export const STANDARD_TABLE: TableRules = {
    headBump: false,
    kiriageMangan: false,
    redFives: 1,
    quadChiitoi: false,
    nagashiMangan: true,
    nineTerminals: true,
    fourWinds: true,
    fourRiichi: true,
    fourKans: true,
    startingPoints: 25000,
    honbaValue: 300,
    length: "S",
    targetPoints: 30000,
    bust: true,
    uma: [15, 5, -5, -15],
    maneman: false
}

function hanOf(name: YakuName, rules: YakuRules, open: boolean): number {
    if (!rules[name].on) {
        return 0;
    }
    return open ? rules[name].open : rules[name].closed;
}

export function applyRules(yaku: Yaku[], rules: YakuRules, open: boolean): Yaku[] {
    const ansYaku: Yaku[] = [];
    
    for (const y of yaku) {
        const han = hanOf(y.name, rules, open);
        if (han > 0) { 
            ansYaku.push({ ...y, han });
        }
        else {
            if (FALLBACKS[y.name]) {
                if (hanOf(FALLBACKS[y.name]!, rules, open) > 0) {
                    ansYaku.push({ name: FALLBACKS[y.name]!, han: hanOf(FALLBACKS[y.name]!, rules, open) });
                }
            }
        }
    }
    return ansYaku;
}
