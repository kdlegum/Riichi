import { type Reading, type Win, winReadings } from "./yaku.js"
import { type YakuRules, STANDARD_RULES, STANDARD_TABLE, TableRules } from "./rules.js";
import { fuOf } from "./fu.js"

function roundUpTo100(n: number): number {
    return Math.ceil(n / 100) * 100;
}

export function basePoints(han: number, fu: number, yakuman: boolean=false, tableRules: TableRules = STANDARD_TABLE): number {
    if (yakuman && han >= 13) {
        return 8000 * Math.floor(han/13);
    }
    if (han === 0) { return 0; }
    if (tableRules.kiriageMangan && ((han === 4 && fu === 30) || (han === 3 && fu === 60))) {
        return 2000;
    }
    if (han <= 4) {
        return Math.min(2000, fu * Math.pow(2, han+2));
    }
    else if (han === 5) {
        return 2000;
    }
    else if (han === 6 || han === 7) {
        return 3000;
    }
    else if (han <= 10) {
        return 4000;
    }
    else if (han === 11 || han === 12) {
        return 6000;
    }
    else {
        return 8000;
    }
}

export function ronPoints(base: number, dealer: boolean): number {
    return dealer ? roundUpTo100(6*base) : roundUpTo100(4*base)
}

export type tsumoPoints = { dealer: number, others: number };

export function tsumoPoints(base: number, dealer: boolean): tsumoPoints {
    const dealerPoints = roundUpTo100(dealer ? 0 : 2*base);
    const othersPoints = roundUpTo100(dealer ? 2*base : base);
    return { dealer: dealerPoints, others: othersPoints };
}

export type Score = { reading: Reading; han: number; fu: number; base: number };

export function bestScore(win: Win, rules: YakuRules = STANDARD_RULES, tableRules: TableRules = STANDARD_TABLE): Score | null {
    const readings = winReadings(win, rules, tableRules);
    let bestBase = 0;
    let bestReading: Reading | null = null;
    let bestHan = 0;
    for (const reading of readings) {
        const fu = fuOf(win, reading);
        const numDora = (reading.yaku.length>0 && win.dora && !reading.yakuman) ? win.dora.dora + win.dora.ura + win.dora.red : 0;
        const han = reading.yaku.reduce((sum, yaku) => sum + yaku.han, 0) + numDora;
        const base = basePoints(han, fu, reading.yakuman, tableRules);
        if (base > bestBase) {
            bestBase = base;
            bestReading = reading;
            bestHan = han;
        }
    }
    if (bestReading) {
        return { reading: bestReading, han: bestHan, fu: fuOf(win, bestReading), base: bestBase };
    }
    return null;
}
