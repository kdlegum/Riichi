
import type { Tile } from "./tiles.js";
import { buildWall } from "./wall.js";
import { deal } from "./deal.js";
import { isWinningHand, tileToIndex } from "./win.js";
import { addedKanOptions, chiOptions, closedKanOptions, forbiddenDiscards, openKanOptions, ponOptions, type Meld } from "./calls.js";


export type RoundState = {
    hands: Tile[][]; // Seat 0 is East
    discards: Tile[][]; // 4 Discard rivers, oldest first
    liveWall: Tile[];
    deadWall: Tile[];
    turn: number;
    phase: "draw" | "discard" | "over" | "call" | "discardAfterCall" | "drawAfterKan" | "ron";
    result: RoundResult | null;
    melds: Meld[][];
    callers: number[];
    winners: number[];
    passedRon: boolean[];
}

export type RoundResult = { type: "tsumo", winner: number } 
                        | { type: "ron", winners: number[], from: number, tile: Tile } 
                        | { type: "exhaustiveDraw" };

export type Action = { type: "draw" }
                   | { type: "discard", tile: Tile }
                   | { type: "tsumo" }
                   | { type: "pon", consumed: Tile[] }
                   | { type: "chi", consumed: Tile[] }
                   | { type: "pass" }
                   | { type: "closedKan", consumed: Tile[] }
                   | { type: "openKan", consumed: Tile[] }
                   | { type: "addedKan", tile: Tile }
                   | { type: "ron"};

export function actingSeat(state: RoundState): number {
    return state.phase === "call" || state.phase === "ron" ? state.callers[0]! : state.turn;
}

function kanCount(state: RoundState): number {
    return state.melds.flat().filter((meld) => meld.type !== "pon" && meld.type !== "chi").length;
}

function canKan(state: RoundState): boolean {
    return state.liveWall.length > 0 && kanCount(state) < 4;
}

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
        melds: [[], [], [], []],
        callers: [],
        winners: [],
        passedRon: [false, false, false, false]
    };
}

function removeOneTile(hand: readonly Tile[], tile: Tile): Tile[] {
    const index = hand.indexOf(tile);
    if (index === -1) {
        throw new Error(`Tile ${tile} not found in hand`);
    }
    return [...hand.slice(0, index), ...hand.slice(index + 1)];
}

// tiles the current player may not throw (only matters right after a call)
function forbiddenNow(state: RoundState): Tile[] {
    if (state.phase !== "discardAfterCall") return [];
    return forbiddenDiscards(state.melds[state.turn]!.at(-1)!);
}

export function applyAction(state: RoundState, action: Action): RoundState {
    if (action.type === "draw") {

        if (state.phase === "drawAfterKan") {
            const spot = kanCount(state) - 1; // the kan we just made is already counted
            const hand = state.hands[state.turn]!;
            return {
                ...state,
                hands: state.hands.with(state.turn, [...hand, state.deadWall[spot]!]),
                // The last live tile joins the dead wall. We store it in the empty rinshan
                // spot so that the dora indicators never move.
                deadWall: state.deadWall.with(spot, state.liveWall.at(-1)!),
                liveWall: state.liveWall.slice(0, -1),
                phase: "discard",
            };
        }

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

        if (state.phase !== "discard" && state.phase !== "discardAfterCall") {
            throw new Error(`Cannot discard in phase ${state.phase}`);
        }

        if (forbiddenNow(state).includes(action.tile)) {
            throw new Error(`Cannot discard ${action.tile} right after calling`);
        }

        const hand = state.hands[state.turn]!;
        const newHand = removeOneTile(hand, action.tile);
        const afterDiscard = {
            ...state,
            hands: state.hands.with(state.turn, newHand),
            discards: state.discards.with(state.turn, [...state.discards[state.turn]!, action.tile]),
        };

        const callers: number[] = [];  

        if (state.liveWall.length === 0) {
            // Check that nobody can ron
            for (const offset of [1, 2, 3]) {
                const seat = (state.turn + offset) % 4;
                // if this seat can ron off this tile, push it
                if (isWinningHand([...state.hands[seat]!, action.tile], state.melds[seat]!.length)) {
                    callers.push(seat);
                }
                if (callers.length > 0) {
                    return { ...afterDiscard, phase: "ron", callers: [] };
                }
            }

            return { ...afterDiscard, phase: "over", result: { type: "exhaustiveDraw" } };
        }

        const next = (state.turn + 1) % 4;


        for (const offset of [1, 2, 3]) {
            const seat = (state.turn + offset) % 4;
            // if this seat can ron off this tile, push it
            if (isWinningHand([...state.hands[seat]!, action.tile], state.melds[seat]!.length)) {
                callers.push(seat);
            }
        }

        // Phase ron if this list is non-empty (priority over chi and pon)

        if (callers.length > 0) {
            return { ...afterDiscard, phase: "ron", callers };
        }

        for (const offset of [1, 2, 3]) {
            const seat = (state.turn + offset) % 4;
            // if this seat can pon action.tile, push it
            if (ponOptions(state.hands[seat]!, action.tile).length > 0) {
                callers.push(seat);
            }
        }
        // if `next` can chi action.tile and isn't in callers already, push it
        if (chiOptions(state.hands[next]!, action.tile).length > 0 && !callers.includes(next)) {
            callers.push(next);
        }

        
        if (callers.length > 0) {
            return { ...afterDiscard, phase: "call", callers };
        }
        return { ...afterDiscard, turn: next, phase: "draw" };
    }
    if (action.type === "tsumo") {

        if (state.phase !== "discard") {
            throw new Error(`Cannot declare tsumo in phase ${state.phase}`);
        }

        const hand = state.hands[state.turn]!;
        if (!isWinningHand(hand, state.melds[state.turn]!.length)) {
            throw new Error(`Player ${state.turn} cannot declare tsumo with hand ${hand}`);
        }
        return {
            ...state,
            phase: "over",
            result: { type: "tsumo", winner: state.turn },
        };
    }

    if (action.type === "pass") {
        if (state.phase !== "call" && state.phase !== "ron") {
            throw new Error(`Cannot pass in phase ${state.phase}`);
        }
        if (state.phase === "call") {
        const callers = state.callers.slice(1);
        // someone still in line? same state, with the shorter callers
        if (callers.length > 0) {
            return { ...state, callers };
        } else {
            // nobody left? the next player after state.turn draws
            const next = (state.turn + 1) % 4;
            return { ...state, turn: next, phase: "draw", callers: [] };
        }
        }
        if (state.phase === "ron") {
            const callers = state.callers.slice(1);
            if (callers.length > 0) {
                return { ...state, callers };
            } else {

                if (state.winners.length > 0) {
                    return { ...state, phase: "over", result: { type: "ron", callers: [], winners: state.winners, from: state.turn, tile: state.discards[state.turn]![state.discards[state.turn]!.length - 1] } };
                }

                if (state.liveWall.length === 0) {
                    return { ...state, phase: "over", result: { type: "exhaustiveDraw" } };
                }



                const next = (state.turn + 1) % 4;
                for (const offset of [1, 2, 3]) {
                const seat = (state.turn + offset) % 4;
                // if this seat can pon action.tile, push it
                if (ponOptions(state.hands[seat]!, state.discards[state.turn]!.at(-1)!).length > 0) {
                    callers.push(seat);
                }
                }
                // if `next` can chi action.tile and isn't in callers already, push it
                if (chiOptions(state.hands[next]!, state.discards[state.turn]!.at(-1)!).length > 0 && !callers.includes(next)) {
                    callers.push(next);
                }

            
            if (callers.length > 0) {
                return { ...state, phase: "call", callers };
            }
                return { ...state, turn: next, phase: "draw", callers: [] };
            }
        }
    }
    if (action.type === "pon" || action.type === "chi" || action.type === "openKan") {
        const isLegal = legalActions(state).some((a) =>
            "consumed" in a && a.type === action.type && a.consumed.join() === action.consumed.join());
        if (!isLegal) {
            throw new Error(`Cannot ${action.type} with ${action.consumed}`);
        }
        const seat = actingSeat(state);
        const pond = state.discards[state.turn]!;
        const meld: Meld = { type: action.type, called: pond.at(-1)!, consumed: action.consumed, from: state.turn }
        let hand = state.hands[seat]!;
        for (const tile of action.consumed) {
            hand = removeOneTile(hand, tile);
        }
        return {
            ...state,
            phase: action.type === "openKan" ? "drawAfterKan" : "discardAfterCall",
            hands: state.hands.with(seat, hand),
            melds: state.melds.with(seat, [...state.melds[seat]!, meld]),
            discards: state.discards.with(state.turn, pond.slice(0, -1)),
            callers: [],
            turn: seat,
        };
    }
    if (action.type === "closedKan") {
        if (state.phase !== "discard" || !canKan(state)) {
            throw new Error(`Cannot declare closed kan in phase ${state.phase} (or no more kans are allowed)`);
        }
        let hand = state.hands[state.turn]!;
        const options = closedKanOptions(hand);
        if (!options.some((o) => o.join() === action.consumed.join())) {
            throw new Error(`Invalid closed kan: ${action.consumed}`);
        }
        for (const tile of action.consumed) {
            hand = removeOneTile(hand, tile);
        }
        return {
            ...state,
            phase: "drawAfterKan",
            hands: state.hands.with(state.turn, hand),
            melds: state.melds.with(state.turn, [...state.melds[state.turn]!, { type: "closedKan", consumed: action.consumed}]),
        }
    }
    if (action.type === "addedKan") {
        const isLegal = legalActions(state).some((a) => a.type === "addedKan" && a.tile === action.tile);
        if (!isLegal) {
            throw new Error(`Cannot add ${action.tile} to a pon`);
        }
        const melds = state.melds[state.turn]!.map((meld): Meld => {
            if (meld.type === "pon" && tileToIndex(meld.called) === tileToIndex(action.tile)) {
                return { ...meld, type: "addedKan", consumed: [...meld.consumed, action.tile] };
            }
            return meld; // the other melds stay as they are
        });
        const newHand = removeOneTile(state.hands[state.turn]!, action.tile);
        return {
            ...state,
            melds: state.melds.with(state.turn, melds),
            hands: state.hands.with(state.turn, newHand),
            phase: "drawAfterKan"
        }
    }

    if (action.type === "ron") {
        if (state.phase !== "ron") {
            throw new Error(`Cannot declare ron in phase ${state.phase}`);
        }
        if (!(state.callers[0] === actingSeat(state))) {
            throw new Error("Cannot declare ron or not the active player");
        }
        const callers = state.callers.slice(1);
        const newWinners = [...state.winners, state.callers[0]];
        if (callers.length > 0) {
            return { ...state, callers: callers };
        }
        else {
            return { ...state, phase: "over", result: { type: "ron", winners: newWinners, from: state.turn, tile: state.discards[state.turn]![state.discards[state.turn]!.length - 1] } }
        }
    }

    throw new Error(`Unknown action type: ${(action as any).type}`);
}

export function legalActions(state: RoundState): Action[] {
    if (state.phase === "draw" || state.phase === "drawAfterKan") {
        return [{ type: "draw" }];
    }
    if (state.phase === "discard" || state.phase === "discardAfterCall") {
        const actions: Action[] = [];
        const hand = state.hands[state.turn]!;
        if (state.phase === "discard" && isWinningHand(hand, state.melds[state.turn]!.length)) {
            actions.push({ type: "tsumo" });
        }
        if (state.phase === "discard" && canKan(state)) {
            for (const option of closedKanOptions(hand)) {
                actions.push({ type: "closedKan", consumed: option });
            }
            for (const option of addedKanOptions(hand, state.melds[state.turn]!)) {
                actions.push({ type: "addedKan", tile: option });
            }
        }

        const forbidden = forbiddenNow(state);
        const tilesSeen: Set<Tile> = new Set();
        for (const tile of hand) {
            if (!tilesSeen.has(tile) && !forbidden.includes(tile)) {
                tilesSeen.add(tile);
                actions.push({ type: "discard", tile });
            }
        }
        return actions;
    }
    if (state.phase === "call") {
        const seat = actingSeat(state);
        const hand = state.hands[seat]!;
        const tile = state.discards[state.turn]!.at(-1)!; // the tile on offer
        const actions: Action[] = [{ type: "pass" }];
        // for each `consumed` in ponOptions(hand, tile), push a pon action
        for (const consumed of ponOptions(hand, tile)) {
            actions.push({ type: "pon", consumed });
        }
        // the same for chi, but only if seat is the one right after state.turn
        for (const consumed of chiOptions(hand, tile)) {
            if ((seat - state.turn + 4) % 4 === 1) {
                actions.push({ type: "chi", consumed });
            }
        }
        if (canKan(state)) {
            for (const consumed of openKanOptions(hand, tile)) {
                actions.push({ type: "openKan", consumed });
            }
        }
        return actions;
    }
    if (state.phase === "ron") {
        return [{ type: "ron" }, { type: "pass"}];
    }

    return [];
}
