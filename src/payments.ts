import { type RoundState, winOf } from "./round.js"
import { bestScore, tsumoPoints, ronPoints } from "./points.js"


export function payments(state: RoundState): number[] {
    const changes = [0, 0, 0, 0];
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
        // Pay points for the yaku
        for (const i of [0, 1, 2, 3]) {
            if (i === result.winner) { continue; }
            else {
                const points = tsumoPoints(result.score.base, result.winner===0)
                if (i === 0) {
                    changes[i]! -= points.dealer;
                    changes[result.winner]! += points.dealer;
                    // Pay honba
                    changes[i]! -= state.honba * state.table.honbaValue * (1/3);
                    changes[result.winner]! += state.honba * state.table.honbaValue * (1/3);
                }
                else {
                    changes[i]! -= points.others;
                    changes[result.winner]! += points.others;
                    // Pay honba
                    changes[i]! -= state.honba * state.table.honbaValue * (1/3);
                    changes[result.winner]! += state.honba * state.table.honbaValue * (1/3);
                }
            }
        }
        // Pay riichi sticks
        changes[result.winner]! += state.riichiSticks * 1000;
    }
    if (result.type==="abortiveDraw") {
        return [0, 0, 0, 0];
    }
    if (result.type === "exhaustiveDraw") {
        if (result.nagashiMangan.length > 0) {
            for (const seat of result.nagashiMangan) {
                const points = tsumoPoints(2000, seat===0)
                
                for (const i of [0, 1, 2, 3]) {
                    if (i === seat) { continue; }
                    else {
                        if (i === 0) {
                            changes[i]! -= points.dealer;
                            changes[seat]! += points.dealer;
                        }
                        else {
                            changes[i]! -= points.others;
                            changes[seat]! += points.others;
                        }
                    }
                }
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