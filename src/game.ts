import { startRound, type RoundState } from "./round.js"
import { STANDARD_RULES, STANDARD_TABLE, YakuRules } from "./rules.js";
import { TableRules } from "./rules.js";
import { payments } from "./payments.js";
import { Score } from "./points.js";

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

export function isRenchan(round: RoundState): boolean {
    if (round.result === null) {
        throw new Error("Round result is null")
    }
    else if (round.result.type === "tsumo") {
        return round.result.winner === 0
    }
    else if (round.result.type === "ron") {
        return round.result.winners.includes(0)
    }
    else if (round.result.type === "exhaustiveDraw") {
        if (round.result.tenpai[0]!) {
            return true
        }
        else { return false }
    }
    else if (round.result.type === "abortiveDraw") {
        return true
    }

    throw new Error("Unhandled round result type")
}

const WINDS = ["E", "S", "W"] as const;

function playersInOrder(scores: number[]): number[] {
    return [0, 1, 2, 3].sort((a, b) => scores[b]! - scores[a]!)
}

function isGameOver(round: RoundState, dealer: number, newScores: number[]): boolean {
    if (round.result!.type === "abortiveDraw") {
        return false;
    }
    if (round.table.bust) {
        if (newScores.some(score => score < 0)) {
            return true;
        }
    }
    
    let lastRoundOrLater: boolean;
    if (round.table.length === "S") {
        lastRoundOrLater = (round.roundWind === "W" || round.roundWind === "S" && dealer === 3)
    }
    else if (round.table.length === "E") {
        lastRoundOrLater = (round.roundWind === "S" || round.roundWind === "E" && dealer === 3)
    }

    if (isRenchan(round)) {
        return lastRoundOrLater! && playersInOrder(newScores)[0]! === dealer && newScores[dealer]! >= round.table.targetPoints
    }
    else {
        return lastRoundOrLater! && newScores.some(score => score >= round.table.targetPoints) ||
        (round.table.length === "E" && round.roundWind === "S" && dealer === 3) ||
        (round.table.length === "S" && round.roundWind === "W" && dealer === 3)
    }
}

export function nextRound(game: GameState): GameState {
    // NOT SEAT SCORES
    let playerScores = [0, 0, 0, 0];

    const seatChanges = payments(game.round);
    const newSeatScores = game.round.scores.map((score, i) => score + seatChanges[i]!);

    for (const [index, score] of newSeatScores.entries()) {
        playerScores[playerAt(game.dealer, index)] = score;
    }

    const dealer = isRenchan(game.round) ? game.dealer : (game.dealer+1) % 4;
    const honba = (isRenchan(game.round) || game.round.result!.type === "abortiveDraw" || game.round.result!.type === "exhaustiveDraw")
                    ? game.round.honba + 1 : 0;
    const riichiSticks = (game.round.result!.type === "tsumo" || game.round.result!.type === "ron") ? 0 : game.round.riichiSticks
    const firstPlayer = playersInOrder(playerScores)[0]!

    if (isGameOver(game.round, game.dealer, playerScores)) {
        return { ...game,
            over: true,
            scores: playerScores.with(firstPlayer, playerScores[firstPlayer]! + riichiSticks*1000)
        }
    }

    const roundWind = (game.dealer === 3 && dealer === 0) ? WINDS[WINDS.indexOf(game.round.roundWind)+1]! : game.round.roundWind

    const newRoundScores = [0, 0, 0, 0].map((val, index) => playerScores[playerAt(dealer, index)]!)

    const newRound = {
        ...startRound(game.seed+1, game.round.rules, game.round.table),
        honba: honba,
        riichiSticks: riichiSticks,
        roundWind: roundWind,
        scores: newRoundScores
    }

    return {
        ...game,
        seed: game.seed + 1,
        dealer: dealer,
        round: newRound,
        scores: playerScores
    }

}

export function finalResults(game: GameState): { player: number, points: number, total: number }[] {
    return playersInOrder(game.scores).map((player, index) => ({
        player: player,
        points: game.scores[player]!,
        total: Math.round((game.scores[player]! - game.round.table.startingPoints) / 100) / 10 + game.round.table.uma[index]!
    }))}