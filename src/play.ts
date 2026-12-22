import type { Action, RoundState } from "./round.js";
import { createRng, type Rng } from "./rng.js"
import { applyAction, legalActions, startRound } from "./round.js"


export type Bot = (actions: readonly Action[]) => Action;

export function randomBot(rng: Rng): Bot {
    return (actions: readonly Action[]) => {
        const index = Math.floor(rng() * actions.length);
        return actions[index]!;
    };
};

export function playRound(seed: number, bot: Bot) {
    const actionLog: Action[] = [];
    const rng = createRng(seed);
    var roundState = startRound(seed);
    while (!(roundState["phase"] === "over")) {
        const availableActions = legalActions(roundState);
        const action = bot(availableActions);
        actionLog.push(action);
        roundState = applyAction(roundState, action);
    }
    return { state: roundState, log: actionLog };
}

export function replay(seed: number, log: Action[]): RoundState {
    const rng = createRng(seed);
    var roundState = startRound(seed);
    for (const action of log) {
        roundState = applyAction(roundState, action);
    }
    return roundState;
};