
import type { Tile } from "./tiles.js";
import { buildWall } from "./wall.js";
import { deal } from "./deal.js";
import { isWinningHand } from "./win.js";

export type RoundState = {
    hands: Tile[][]; // Seat 0 is East
    discards: Tile[][]; // 4 Discard rivers, oldest first
    liveWall: Tile[];
    deadWall: Tile[];
    turn: number;
    phase: "draw" | "discard" | "over";
    result: RoundResult | null;
}

type RoundResult = { type: "tsumo", winner: number } | { type: "exhaustiveDraw" };

export type Action = { type: "draw" }
                   | { type: "discard", tile: Tile }
                   | { type: "tsumo" };

export function startRound(seed: number): RoundState {
    const wall = buildWall(seed);
    const { hands, liveWall, deadWall } = deal(wall);
    return {
        hands,
        discards: [[], [], [], []],
        liveWall,
        deadWall,
        turn: 0,
        phase: "draw",
        result: null,
    };
}

function removeOneTile(hand: readonly Tile[], tile: Tile): Tile[] {
    const index = hand.indexOf(tile);
    if (index === -1) {
        throw new Error(`Tile ${tile} not found in hand`);
    }
    return [...hand.slice(0, index), ...hand.slice(index + 1)];
}

export function applyAction(state: RoundState, action: Action): RoundState {
    if (action.type === "draw") {

        if (state.phase !== "draw") {
            throw new Error(`Cannot draw in phase ${state.phase}`);
        }
        if (state.liveWall.length === 0) {
            throw new Error("Cannot draw from an empty wall");
        }

        const hand = state.hands[state.turn]!;
        const newHand = [...hand, state.liveWall[0]!];
        return {
            ...state,
            hands: state.hands.with(state.turn, newHand),
            liveWall: state.liveWall.slice(1),
            phase: "discard",
        };
    }
    if (action.type === "discard") {

        if (state.phase !== "discard") {
            throw new Error(`Cannot discard in phase ${state.phase}`);
        }

        const hand = state.hands[state.turn]!;
        const newHand = removeOneTile(hand, action.tile);
        if (state.liveWall.length === 0) {
            return {
                ...state,
                phase: "over",
                discards: state.discards.with(state.turn, [...state.discards[state.turn]!, action.tile]),
                hands: state.hands.with(state.turn, newHand),
                result: { type: "exhaustiveDraw" },
            };
        }
        else { 
            return {
            ...state,
            turn: (state.turn + 1) % 4,
            hands: state.hands.with(state.turn, newHand),
            discards: state.discards.with(state.turn, [...state.discards[state.turn]!, action.tile]),
            phase: "draw",
            } 
        };
    }
    if (action.type === "tsumo") {

        if (state.phase !== "discard") {
            throw new Error(`Cannot declare tsumo in phase ${state.phase}`);
        }

        const hand = state.hands[state.turn]!;
        if (!isWinningHand(hand)) {
            throw new Error(`Player ${state.turn} cannot declare tsumo with hand ${hand}`);
        }
        return {
            ...state,
            phase: "over",
            result: { type: "tsumo", winner: state.turn },
        };
    }
    throw new Error(`Unknown action type: ${(action as any).type}`);
}

export function legalActions(state: RoundState): Action[] {
    if (state.phase === "draw") {
        return [{ type: "draw" }];
    }
    if (state.phase === "discard") {
        const actions: Action[] = [];
        const hand = state.hands[state.turn]!;
        if (isWinningHand(hand)) {
            actions.push({ type: "tsumo" });
        }
        const tilesSeen: Set<Tile> = new Set();
        for (const tile of hand) {
            if (!tilesSeen.has(tile)) {
                tilesSeen.add(tile);
                actions.push({ type: "discard", tile });
            }
        }
        return actions;
    }
    return [];
}
