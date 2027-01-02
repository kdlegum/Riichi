import { startRound, type RoundState } from "./round.js"
import { STANDARD_RULES, STANDARD_TABLE, YakuRules } from "./rules.js";
import { TableRules } from "./rules.js";

export type GameState = {
    seed: number;
    dealer: number;
    scores: number[];
    round: RoundState;
    over: boolean
}

export function playerAt(dealer: number, seat: number): number {
    return (dealer + seat) % 4;
}

export function startGame(seed: number, rules: YakuRules=STANDARD_RULES, table: TableRules=STANDARD_TABLE): GameState {
    return {
        seed: seed,
        dealer: 0,
        scores: [table.startingPoints, table.startingPoints, table.startingPoints, table.startingPoints],
        round: startRound(seed, rules, table),
        over: false
    }
}