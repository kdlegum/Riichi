import { type RoundState, winOf } from "./round.js"
import { bestScore, tsumoPoints, ronPoints } from "./points.js"
import { YakuName, type Yaku } from "./yaku.js";
import { type Meld } from "./calls.js";

function pao(melds: Meld[], name: YakuName): number | null {
    if (name === "daisangen") {
        const dragonMelds = melds.filter((meld) => ["P", "F", "C"].includes(meld.consumed[0]!));
        if (dragonMelds.length < 3) {
            return null;
        }
        else {
            if (dragonMelds[2]!.type === "closedKan") { return null;}
            else { return dragonMelds[2]!.from }
        }
    }
    if (name === "daisuushii") {
        const windMelds = melds.filter((meld) => ["E", "S", "W", "N"].includes(meld.consumed[0]!));
        if (windMelds.length < 4) {
            return null;
        }
        else {
            if (windMelds[3]!.type === "closedKan") { return null;}
            else { return windMelds[3]!.from }
        }
    }
    return null;
}

function payTsumo(changes: number[], winner: number, base: number) {
    const points = tsumoPoints(base, winner===0)
                
    for (const i of [0, 1, 2, 3]) {
        if (i === winner) { continue; }
        else {
            if (i === 0) {
                changes[i]! -= points.dealer;
                changes[winner]! += points.dealer;
            }
            else {
                changes[i]! -= points.others;
                changes[winner]! += points.others;
            }
        }
    }
}

export function payments(state: RoundState): number[] {
    let changes = [0, 0, 0, 0];
    const result = state.result!;
    if (result.type === "ron") {
        // Change this if in the future would like to change the rule that honba gets paid to the first player only after double/triple ron.
        let honbaPaid = false;
        let riichiSticksPaid = false;
        for (let i = 0; i < result.winners.length; i++) {
            const winner = result.winners[i]!;
            const score  = result.scores[i]!;
            const points = ronPoints(score.base, winner===0)

            // Pay points for the yaku
            changes[winner]! += points
            changes[result.from]! -= points

            // Pay honba
            if (!honbaPaid) {
                changes[winner]! += state.honba * state.table.honbaValue
                honbaPaid = true;
                changes[result.from]! -= state.honba * state.table.honbaValue
            }

            // Riichi sticks
            if (!riichiSticksPaid) {
                changes[winner]! += state.riichiSticks * 1000
                riichiSticksPaid = true;
            }
        }
    }
    if (result.type === "tsumo") {

        let blamed: number | null = null;

        if (result.score.reading.yakuman) {
            for (const yakuman of result.score.reading.yaku) {
                const paoValue = pao(state.melds[result.winner]!, yakuman.name);

                if (paoValue !== null) {
                    blamed = paoValue;
                    const baseScore = yakuman.han / 13*8000
                    changes[paoValue]! -= ronPoints(baseScore, result.winner===0);
                    changes[result.winner]! += ronPoints(baseScore, result.winner===0);
                }
                else {
                    payTsumo(changes, result.winner, result.score.base)
                }
            }
        }
        else {
        // Pay points for the yaku
        for (const i of [0, 1, 2, 3]) {
            if (i === result.winner) { continue; }
            else {
                const points = tsumoPoints(result.score.base, result.winner===0)
                if (i === 0) {
                    changes[i]! -= points.dealer;
                    changes[result.winner]! += points.dealer;
                }
                else {
                    changes[i]! -= points.others;
                    changes[result.winner]! += points.others;
                }
            }
        }
    }
    // Pay riichi sticks
    changes[result.winner]! += state.riichiSticks * 1000;
    // pay honba
    if (blamed !== null) {
        changes[blamed]! -= state.honba * state.table.honbaValue;
        changes[result.winner]! += state.honba * state.table.honbaValue;
    }
    else {
        changes[result.winner]! += state.honba * state.table.honbaValue;
        for (const i of [0, 1, 2, 3]) {
            if (i !== result.winner) {
                changes[i]! -= state.honba * state.table.honbaValue * (1/3);
            }
        }
    }
    }
    if (result.type==="abortiveDraw") {
        return [0, 0, 0, 0];
    }
    if (result.type === "exhaustiveDraw") {
        if (result.nagashiMangan.length > 0) {
            for (const seat of result.nagashiMangan) {
                payTsumo(changes, seat, 2000);
            }
        }
        else {
            const numTenpaiPlayers = result.tenpai.filter((i) => i).length;
            const notenBappu = 3000 / (4-numTenpaiPlayers);
            const tenpaiPoints = 3000 / numTenpaiPlayers;
            if (numTenpaiPlayers === 0 || numTenpaiPlayers === 4) {
                return [0, 0, 0, 0];
            }
            for (const i of [0, 1, 2, 3]) {
                if (!result.tenpai[i]) {
                    changes[i]! -= notenBappu;
                }
                else if (result.tenpai[i]) {
                    changes[i]! += tenpaiPoints;
                }
            }
        }
    }
    return changes;
}