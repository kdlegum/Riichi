import type { Action, RoundState } from "./round.js";
import type { Rng } from "./rng.js"
import { applyAction, legalActions, startRound } from "./round.js"
import { GameState, nextRound, startGame } from "./game.js";


export type Bot = (actions: readonly Action[]) => Action;

export function randomBot(rng: Rng): Bot {
    return (actions: readonly Action[]) => {
        const index = Math.floor(rng() * actions.length);
        return actions[index]!;
    };
};

export function playRound(seed: number, bot: Bot, start: RoundState=startRound(seed)) {
    const actionLog: Action[] = [];
    let roundState = start;
    while (roundState.phase !== "over") {
        const availableActions = legalActions(roundState);
        const action = bot(availableActions);
        actionLog.push(action);
        roundState = applyAction(roundState, action);
    }
    return { state: roundState, log: actionLog };
}

export function replay(seed: number, log: Action[]): RoundState {
    let roundState = startRound(seed);
    for (const action of log) {
        roundState = applyAction(roundState, action);
    }
    return roundState;
};

export function playGame(seed: number, bot: Bot): GameState {
    let game = startGame(seed);
    while (!game.over) {
        game.round = playRound(seed, bot, game.round).state;
        game = nextRound(game)
    }
    return game
}