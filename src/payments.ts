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

    return changes;
}