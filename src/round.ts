
import { type Tile, YAOCHUUHAI } from "./tiles.js";
import { buildWall } from "./wall.js";
import { deal } from "./deal.js";
import { indexToTile, isThirteenOrphans, tileToIndex, waits } from "./win.js";
import { addedKanOptions, chiOptions, closedKanOptions, forbiddenDiscards, meldTiles, openKanOptions, ponOptions, type Meld } from "./calls.js";
import { removeOneTile } from "./hand.js";
import { isTenpai, riichiKanOptions, riichiOptions } from "./riichi.js";
import type { Win, Yaku } from "./yaku.js";
import { STANDARD_RULES, type YakuRules, STANDARD_TABLE, type TableRules } from "./rules.js";
import { bestScore, type Score } from "./points.js";
import { countDora } from "./dora.js";
import { isCopying, manemanPoints } from "./maneman.js";


export type RoundState = {
    hands: Tile[][]; // Seat 0 is East
    discards: Tile[][]; // 4 Discard rivers, oldest first
    liveWall: Tile[];
    deadWall: Tile[];
    turn: number;
    phase: "draw" | "discard" | "over" | "call" | "discardAfterCall" | "drawAfterKan" | "ron" | "declare";
    result: RoundResult | null;
    melds: Meld[][];
    callers: number[];
    winners: number[];
    passedRon: boolean[];
    riichi: boolean[];
    doraCount: number; // how many dora indicators are face up
    chankanTile: Tile | null; // the tile of a kan that can be robbed right now
    rules: YakuRules;
    roundWind: "E" | "S" | "W";
    rinshan: boolean;
    doubleRiichi: boolean[];
    ippatsu: boolean[];
    riichiDiscard: boolean;
    openRiichi: boolean[];
    table: TableRules
    tenpaiDeclared: boolean[];
    scores: number[];
    honba: number;
    riichiSticks: number;
}

export type RoundResult = { type: "tsumo", winner: number, score: Score } 
                        | { type: "ron", winners: number[], from: number, tile: Tile, scores: Score[] } 
                        | { type: "exhaustiveDraw", tenpai: boolean[], nagashiMangan: number[] }
                        | { type: "abortiveDraw", reason: reason };

export type reason = "nineTerminalDraw" | "fourWindDraw" | "fourKanDraw" | "fourRiichiDraw";


export type Action = { type: "draw" }
                   | { type: "discard", tile: Tile }
                   | { type: "tsumo" }
                   | { type: "pon", consumed: Tile[] }
                   | { type: "chi", consumed: Tile[] }
                   | { type: "pass" }
                   | { type: "closedKan", consumed: Tile[] }
                   | { type: "openKan", consumed: Tile[] }
                   | { type: "addedKan", tile: Tile }
                   | { type: "ron"}
                   | { type: "riichi", tile: Tile }
                   | { type: "openRiichi", tile: Tile }
                   | { type: "declareTenpai" }
                   | { type: "declareNoten"}
                   | { type: "declareNineTerminals" };

export function doraIndicators(state: RoundState): Tile[] {
    return state.deadWall.slice(4, 4 + state.doraCount);
}

export function uraIndicators(state: RoundState): Tile[] {
    return state.deadWall.slice(9, 9 + state.doraCount);
}

export function actingSeat(state: RoundState): number {
    return state.phase === "call" || state.phase === "ron" || state.phase === "declare" ? state.callers[0]! : state.turn;
}

function kanCount(state: RoundState): number {
    return state.melds.flat().filter((meld) => meld.type !== "pon" && meld.type !== "chi").length;
}

function canKan(state: RoundState): boolean {
    return state.liveWall.length > 0 && kanCount(state) < 4;
}

export function startRound(seed: number, rules: YakuRules=STANDARD_RULES, table: TableRules=STANDARD_TABLE): RoundState {
    const wall = buildWall(seed, table.redFives);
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
        passedRon: [false, false, false, false],
        riichi: [false, false, false, false],
        openRiichi: [false, false, false, false],
        doraCount: 1,
        chankanTile: null,
        rules: rules,
        roundWind: "E",
        rinshan: false,
        doubleRiichi: [false, false, false, false],
        ippatsu: [false, false, false, false],
        riichiDiscard: false,
        table: table,
        tenpaiDeclared: [false, false, false, false],
        scores: [table.startingPoints, table.startingPoints, table.startingPoints, table.startingPoints],
        honba: 0,
        riichiSticks: 0
    };
}

function isRiichi(state: RoundState, seat: number): boolean {
    return state.riichi[seat]!;
}

// the closed kans the current player may make: in riichi there are extra rules
function closedKansNow(state: RoundState): Tile[][] {
    const hand = state.hands[state.turn]!;
    return isRiichi(state, state.turn) ? riichiKanOptions(hand, state.melds[state.turn]!, state.table.quadChiitoi) : closedKanOptions(hand);
}

// tiles the current player may not throw: right after a call, or because they deal into an open riichi
function forbiddenNow(state: RoundState): Tile[] {
    const forbiddendiscards: Tile[] = [];
    if (state.phase === "discardAfterCall") {
        forbiddendiscards.push(...forbiddenDiscards(state.melds[state.turn]!.at(-1)!));
    }
    if (state.openRiichi.some((v) => v)) {
        forbiddendiscards.push(...openRiichiTiles(state))
    }
    if (state.hands[state.turn]!.every((tile) => forbiddendiscards.includes(tile))) {
        return state.phase === "discardAfterCall" ? forbiddenDiscards(state.melds[state.turn]!.at(-1)!) : [];
    }
    return forbiddendiscards;
}

// The tile that was just thrown.
function lastDiscard(state: RoundState): Tile {
    return state.discards[state.turn]!.at(-1)!;
}

// The tile people can win on: the kan tile if a kan is being robbed, otherwise the last discard.
function tileOnOffer(state: RoundState): Tile {
    return state.chankanTile ?? lastDiscard(state);
}

function canWin(state: RoundState, seat: number): boolean {
    return bestScore(winOf(state, seat), state.rules, state.table) !== null;
}

function canRon(state: RoundState, seat: number): boolean {
    return canWin(state, seat) && !isFuriten(state, seat);
}

// Everyone who can win on the tile on offer, in turn order.
function whoCanRon(state: RoundState): number[] {
    const callers: number[] = [];
    for (const offset of [1, 2, 3]) {
        const seat = (state.turn + offset) % 4;
        if (canRon(state, seat)) {
            callers.push(seat);
        }
    }
    return callers;
}

// A kan has just been made. The callers may rob it; with none, it simply goes ahead.
function offerKan(afterKan: RoundState, callers: number[]): RoundState {
    if (callers.length > 0) {
        return { ...afterKan, phase: "ron", callers };
    }
    return { ...afterKan, phase: "drawAfterKan", callers: [], chankanTile: null, ippatsu: [false, false, false, false] };
}

function isAbortiveDraw(state: RoundState): reason | null {
    // 四風連打
    if (state.table.fourWinds) {
        if (state.melds.flat().length === 0 && state.discards.every((river) => river.length === 1)) {
            const first = state.discards[0]![0]!;
            if (state.discards.every((river) => river[0] === first) && ["N", "S", "E", "W"].includes(first)) {
                return "fourWindDraw";
            }
        }
    }
    // 四槓散了
    if (state.table.fourKans && kanCount(state) >= 4) {
        if (state.melds.filter((meldList) => meldList.some((meld) => (meld.type !== "pon" && meld.type !== "chi"))).length >= 2) {
            return "fourKanDraw";
        }
    }
    // スーチャーリーチ
    if (state.table.fourRiichi && [0, 1, 2, 3].every((seat) => isRiichi(state, seat) || (state.riichiDiscard && state.turn === seat))) {
        return "fourRiichiDraw";
    }
    return null;
}

// The copied player gives these points to the copier.
function payCopier(state: RoundState, copierSeat: number, copiedSeat: number, payment: number): RoundState {
    return {
        ...state,
        scores: state.scores
            .with(copierSeat, state.scores[copierSeat]! + payment)
            .with(copiedSeat, state.scores[copiedSeat]! - payment)
    };
}

// 真似満: everybody who copies somebody else's discards gets paid by them.
function payManeman(state: RoundState): RoundState {
    let newState = state;

    // The player who just threw may have made their streak longer.
    const turns = state.discards[state.turn]!.length;
    for (let copiedSeat = 0; copiedSeat < state.turn; copiedSeat++) {
        if (isCopying(state.discards[copiedSeat]!, state.discards[state.turn]!)) {
            const payment = manemanPoints(turns) - manemanPoints(turns - 1);
            newState = payCopier(newState, state.turn, copiedSeat, payment);
        }
    }

    // If the wall has run out, everybody who is still copying gets a yakuman.
    if (state.liveWall.length === 0) {
        for (const copierSeat of [1, 2, 3]) {
            const turns = state.discards[copierSeat]!.length;
            for (let copiedSeat = 0; copiedSeat < copierSeat; copiedSeat++) {
                if (isCopying(state.discards[copiedSeat]!, state.discards[copierSeat]!) && turns >= 5) {
                    const payment = 32000 - manemanPoints(turns);
                    newState = payCopier(newState, copierSeat, copiedSeat, payment);
                }
            }
        }
    }
    return newState;
}

// Nobody won on the last discard, so what happens next?
function afterNoRon(state: RoundState): RoundState {
    let newState = { ...state }
    if (state.riichiDiscard) {
        newState = { ...state, scores: state.scores.with(state.turn, state.scores[state.turn]! - 1000), riichiSticks: state.riichiSticks + 1 }
    }
    if (state.table.maneman && state.melds.flat().every(meld => meld.type === "closedKan")) {
        newState = payManeman(newState);
    }
    if (isAbortiveDraw(state)) {
        return { ...newState, phase: "over", callers: [], result: { type: "abortiveDraw", reason: isAbortiveDraw(state)! } };
    }
    if (state.liveWall.length === 0) {
        return { ...newState, phase: "declare", callers: [0, 1, 2, 3] };
    }

    const tile = lastDiscard(state);
    const next = (state.turn + 1) % 4;
    const callers: number[] = [];
    for (const offset of [1, 2, 3]) {
        const seat = (state.turn + offset) % 4;
        // if this seat can pon the tile, push it
        if (ponOptions(state.hands[seat]!, tile).length > 0 && !isRiichi(state, seat)) {
            callers.push(seat);
        }
    }
    // if `next` can chi the tile and isn't in callers already, push it
    if (chiOptions(state.hands[next]!, tile).length > 0 && !callers.includes(next) && !isRiichi(state, next)) {
        callers.push(next);
    }

    if (callers.length > 0) {
        return { ...newState, phase: "call", callers };
    }
    return { ...newState, turn: next, phase: "draw", callers: [] };
}

// callers[0] has just said ron (and is in winners) or pass. Who's next?
function nextRonAnswer(state: RoundState): RoundState {
    const callers = state.callers.slice(1);
    const headBumped = state.table.headBump && state.winners.length > 0; // 頭ハネ: the first ron ends it
    if (callers.length > 0 && !headBumped) {
        return { ...state, callers };
    }
    if (state.winners.length > 0) {
        return {
            ...state,
            phase: "over",
            callers: [],
            result: { type: "ron", winners: state.winners, from: state.turn, tile: tileOnOffer(state), scores: state.winners.map((winner) => bestScore(winOf(state, winner), state.rules, state.table)!) },
        };
    }
    if (state.chankanTile !== null) {
        return offerKan(state, []); // everyone passed, so the kan goes ahead
    }
    return afterNoRon(state);
}

function nextDeclareAnswer(state: RoundState): RoundState {
    const declarers = state.callers.slice(1);
    if (declarers.length > 0) {
        return { ...state, callers: declarers };
    }
    return { ...state, phase: "over", callers: [], result: { type: "exhaustiveDraw", tenpai: state.tenpaiDeclared, nagashiMangan: state.table.nagashiMangan === true ? [0, 1, 2, 3].filter((seat) => isNagashiMangan(state, seat)) : [] } };
}

function isNagashiMangan(state: RoundState, seat: number): boolean {
    const allMelds = state.melds.flat();
    const ownDiscards = state.discards[seat]!;
    return ownDiscards.every((tile) => YAOCHUUHAI.includes(tile)) && allMelds.every((meld) => meld.type === "closedKan" || meld.from !== seat);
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
                rinshan: true,
                phase: "discard",
                riichiDiscard: false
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
            riichiDiscard: false
        };
    }
    if (action.type === "discard") {

        if (state.phase !== "discard" && state.phase !== "discardAfterCall") {
            throw new Error(`Cannot discard in phase ${state.phase}`);
        }

        if (forbiddenNow(state).includes(action.tile)) {
            throw new Error(`Cannot discard ${action.tile} right after calling`);
        }

        if (isRiichi(state, state.turn) && action.tile !== state.hands[state.turn]!.at(-1)) {
            throw new Error(`Cannot discard ${action.tile} when riichi is declared`);
        }

        const hand = state.hands[state.turn]!;
        const newHand = removeOneTile(hand, action.tile);
        // If want to make the rule that furiten lasts forever after riichi optional, will change this
        const newPassedRon = isRiichi(state, state.turn) ? state.passedRon : state.passedRon.with(state.turn, false);

        let afterDiscard = {
            ...state,
            hands: state.hands.with(state.turn, newHand),
            discards: state.discards.with(state.turn, [...state.discards[state.turn]!, action.tile]),
            passedRon: newPassedRon,
            doraCount: kanCount(state) + 1,
            rinshan: false,
            ippatsu: state.ippatsu.with(state.turn, false),
        };

        // Who can win on this tile? They get asked before anyone can call it.
        const callers = whoCanRon(afterDiscard);
        afterDiscard = markMissedWins(afterDiscard, callers);
        if (callers.length > 0) {
            return { ...afterDiscard, phase: "ron", callers };
        }
        return afterNoRon(afterDiscard);
    }
    if (action.type === "tsumo") {

        if (state.phase !== "discard") {
            throw new Error(`Cannot declare tsumo in phase ${state.phase}`);
        }

        const hand = state.hands[state.turn]!;
        if (!canWin(state, state.turn)) {
            throw new Error(`Player ${state.turn} cannot declare tsumo with hand ${hand}`);
        }
        return {
            ...state,
            phase: "over",
            result: { type: "tsumo", winner: state.turn, score: bestScore(winOf(state, state.turn), state.rules, state.table)! },
        };
    }

    if (action.type === "pass") {
        if (state.phase === "ron") {
            return nextRonAnswer({ ...state, passedRon: state.passedRon.with(actingSeat(state), true) });
        }
        if (state.phase !== "call") {
            throw new Error(`Cannot pass in phase ${state.phase}`);
        }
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
            ippatsu: [false, false, false, false],
            riichiDiscard: false
        };
    }
    if (action.type === "closedKan") {
        if (state.phase !== "discard" || !canKan(state)) {
            throw new Error(`Cannot declare closed kan in phase ${state.phase} (or no more kans are allowed)`);
        }
        let hand = state.hands[state.turn]!;
        const options = closedKansNow(state);
        if (!options.some((o) => o.join() === action.consumed.join())) {
            throw new Error(`Invalid closed kan: ${action.consumed}`);
        }
        for (const tile of action.consumed) {
            hand = removeOneTile(hand, tile);
        }

        const afterKan: RoundState = {
            ...state,
            melds: state.melds.with(state.turn, [...state.melds[state.turn]!, { type: "closedKan", consumed: action.consumed}]),
            hands: state.hands.with(state.turn, hand),
            doraCount: kanCount(state) + 2,
            chankanTile: action.consumed[0]!,
            ippatsu: [false, false, false, false],
            riichiDiscard: false
        };

        // Only thirteen orphans can rob a closed kan.
        const callers = whoCanRon(afterKan).filter((seat) =>
            isThirteenOrphans([...afterKan.hands[seat]!, tileOnOffer(afterKan)])
        );
        return offerKan(afterKan, callers);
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

        let afterKan: RoundState = {
            ...state,
            melds: state.melds.with(state.turn, melds),
            hands: state.hands.with(state.turn, newHand),
            chankanTile: action.tile,
            doraCount: kanCount(state) + 1,
            riichiDiscard: false
        };

        const callers = whoCanRon(afterKan);
        afterKan = markMissedWins(afterKan, callers);

        return offerKan(afterKan, callers);
    }

    if (action.type === "ron") {
        if (state.phase !== "ron") {
            throw new Error(`Cannot declare ron in phase ${state.phase}`);
        }
        return nextRonAnswer({ ...state, winners: [...state.winners, actingSeat(state)] });
    }

    if (action.type === "riichi" || action.type === "openRiichi") {
        const isLegal = legalActions(state).some((a) => a.type === action.type && a.tile === action.tile);
        if (!isLegal) {
            throw new Error(`Cannot declare riichi with tile ${action.tile}`);
        }
        let afterRiichi = {...applyAction({...state, riichiDiscard: true}, { type: "discard", tile: action.tile }), ippatsu: state.ippatsu.with(state.turn, true), riichi: state.riichi.with(state.turn, true) };
        // Check for double riichi
        if (state.melds.flat().length === 0 && state.discards[state.turn]!.length === 0) {
            afterRiichi = { ...afterRiichi, doubleRiichi: state.doubleRiichi.with(state.turn, true) };
        }
        // Check for open riichi
        if (action.type === "openRiichi") {
            return { ...afterRiichi, openRiichi: state.openRiichi.with(state.turn, true) };
        }
        // throw first, then lock the hand: the tile you declare with can be any tile
        return { ...afterRiichi };
    }

    if (action.type === "declareNoten" || action.type === "declareTenpai") {
        
        const isLegal = legalActions(state).some((a) => a.type === action.type);
        if (!isLegal) {
            throw new Error(`Cannot declare ${action.type}`);
        }
        return nextDeclareAnswer({ ...state, tenpaiDeclared: state.tenpaiDeclared.with(actingSeat(state), action.type === "declareTenpai") });
    }

    if (action.type === "declareNineTerminals") {
        const isLegal = legalActions(state).some((a) => a.type === action.type);
        if (!isLegal) {
            throw new Error(`Cannot declare nine terminals`);
        }
        return { ...state, phase: "over", result: { type: "abortiveDraw", reason: "nineTerminalDraw" }};
    }

    throw new Error(`Unknown action type: ${(action as any).type}`);
}

function openRiichiTiles(state: RoundState): Tile[] {
    if (isRiichi(state, state.turn)) {
        return []
    }
    else {
        const openRiichiWaits: Tile[] = [];
        for (const offset of [1, 2, 3]) {
            const seat = (state.turn+offset) % 4;
            if (state.openRiichi[seat] && !isFuriten(state, seat)) {
                openRiichiWaits.push(...waits(state.hands[seat]!, state.melds[seat]!.length, state.table.quadChiitoi))
            }
        }
        return state.hands[state.turn]!.filter((tile) => openRiichiWaits.map((tile) => tileToIndex(tile)).includes(tileToIndex(tile)));
    }
}

export function legalActions(state: RoundState): Action[] {
    if (state.phase === "draw" || state.phase === "drawAfterKan") {
        return [{ type: "draw" }];
    }
    if (state.phase === "discard" || state.phase === "discardAfterCall") {
        const actions: Action[] = [];
        const hand = state.hands[state.turn]!;
        if (state.phase === "discard" && canWin(state, state.turn)) {
            actions.push({ type: "tsumo" });
        }
        if (state.phase === "discard" && canKan(state)) {
            for (const option of closedKansNow(state)) {
                actions.push({ type: "closedKan", consumed: option });
            }
            for (const option of addedKanOptions(hand, state.melds[state.turn]!)) {
                if (!openRiichiTiles(state).includes(option)) {
                    actions.push({ type: "addedKan", tile: option });
                }
            }
        }

        // if first turn and there are at least 9 terminals, you can call nineTerminalDraw

        if (isFirstTurn(state, state.turn) && state.table.nineTerminals) {
            const seenTerminals: Tile[] = [];
            for (const tile of state.hands[state.turn]!) {
                if (YAOCHUUHAI.includes(tile) && !seenTerminals.includes(tile)) {
                    seenTerminals.push(tile);
                }
            }
            if (seenTerminals.length >= 9) {
                actions.push({type: "declareNineTerminals"});
            }
        }

        // in riichi you can only throw the tile you just drew
        if (isRiichi(state, state.turn)) {
            actions.push({ type: "discard", tile: hand.at(-1)! });
            return actions;
        }

        const forbidden = forbiddenNow(state);
        const tilesSeen: Set<Tile> = new Set();
        for (const tile of hand) {
            if (!tilesSeen.has(tile) && !forbidden.includes(tile)) {
                tilesSeen.add(tile);
                actions.push({ type: "discard", tile });
            }
        }

        // 4 tiles left means you get at least one more draw
        if (state.phase === "discard" && state.liveWall.length >= 4) {
            for (const tile of riichiOptions(hand, state.melds[state.turn]!, state.table.quadChiitoi)) {
                if (!forbiddenNow(state).includes(tile) && state.scores[state.turn]! >= 1000) {
                    actions.push({ type: "riichi", tile });
                    if (state.rules.openRiichi.on) {
                        actions.push({ type: "openRiichi", tile });
                    }
                }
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
    if (state.phase === "declare") {
        const player = actingSeat(state);
        if (isRiichi(state, player)) {
            return [{ type: "declareTenpai" }];
        }
        else if (isTenpai(state.hands[player]!, state.melds[player]!, state.table.quadChiitoi)) {
            return [{ type: "declareTenpai" }, { type: "declareNoten" }];
        }
        else {
            return [{ type: "declareNoten" }];
        }
    }

    return [];
}

// Every tile this seat has thrown: their pond, plus the ones that were called.
// A red five comes back as a plain five.
function allDiscardTiles(state: RoundState, seat: number): Tile[] {
    const thrown = [...state.discards[seat]!];
    for (const meld of state.melds.flat()) {
        if (meld.type !== "closedKan" && meld.from === seat) {
            thrown.push(meld.called);
        }
    }
    return thrown.map((tile) => indexToTile(tileToIndex(tile)));
}

export function isFuriten(state: RoundState, seat: number): boolean {
    if (state.passedRon[seat]) {
        return true;
    }
    const thrown = allDiscardTiles(state, seat);
    return waits(state.hands[seat]!, state.melds[seat]!.length, state.table.quadChiitoi).some((wait) => thrown.includes(wait));
}

// Return true if there are no discards in their river, and no melds in the whole table.
function isFirstTurn(state: RoundState, seat: number): boolean {
    return state.discards[seat]!.length === 0 && state.melds.flat().length === 0;
}

export function winOf(state: RoundState, seat: number): Win {
    const roundYaku: Yaku[] = [];
    const roundYakuman: Yaku[] = [];
    // Double riichi
    if (state.doubleRiichi[seat]) {
        roundYaku.push({name: "doubleRiichi", han: 2});
    }
    // Riichi
    else if (state.riichi[seat]) {
        roundYaku.push({name: "riichi", han: 1})
    }
    // Chankan
    if (state.chankanTile) {
        roundYaku.push({name: "chankan", han: 1});
    }
    // Haitei
    if (state.turn === seat && state.liveWall.length === 0 && !state.rinshan) {
        roundYaku.push({name: "haitei", han: 1});
    }
    // Houtei
    if (state.turn !== seat && state.liveWall.length === 0) {
        roundYaku.push({name: "houtei", han: 1});
    }
    // Rinshan
    if (state.rinshan && state.turn === seat) {
        roundYaku.push({name: "rinshan", han: 1});
    }
    // Ippatsu
    if (state.ippatsu[seat]!) {
        roundYaku.push({name: "ippatsu", han: 1});
    }
    // Tenhou
    if (isFirstTurn(state, seat) && seat === 0 && state.turn === seat) {
        roundYakuman.push({name: "tenhou", han: 13});
    }
    // Chiihou
    if (isFirstTurn(state, seat) && seat !== 0 && state.turn === seat) {
        roundYakuman.push({name: "chiihou", han: 13});
    }
    // Renhou
    if (isFirstTurn(state, seat) && seat !== 0 && state.turn !== seat) {
        roundYaku.push({name: "renhou", han: 8});
    }
    // Tsubamegaeshi
    if (state.riichiDiscard && state.turn !== seat) {
        roundYaku.push({name: "tsubamegaeshi", han: 1});
    }
    // Open Riichi
    if (state.openRiichi[seat]) {
        roundYaku.push({name: "openRiichi", han: 1});
    }
    // Dora
    const wholeHand: Tile[] = state.turn === seat ? 
        [...state.hands[seat]!, ...state.melds[seat]!.flatMap((m) => meldTiles(m))] : 
        [...state.hands[seat]!, tileOnOffer(state), ...state.melds[seat]!.flatMap((m) => meldTiles(m))];
    // Normal dora
    const doraCount = countDora(wholeHand, doraIndicators(state));
    // Ura dora
    const uraCount = state.riichi[seat] ? countDora(wholeHand, uraIndicators(state)) : 0;
    // aka
    const akadoraCount = wholeHand.filter((t) => t === "5mr" || t === "5pr" || t === "5sr").length;


    if (state.turn === seat) {
        // Is a tsumo
        return { hand: [...state.hands[seat]!], 
            tsumo: true, 
            melds: state.melds[seat]!, 
            roundWind: state.roundWind, 
            seatWind: ["E", "S", "W", "N"][seat]! as Tile, 
            winningTile: state.hands[seat]!.at(-1)!,
            roundYaku: roundYaku,
            roundYakuman: roundYakuman,
            dora: { dora: doraCount, ura: uraCount, red: akadoraCount }
         };
    }
    else {
        // Is a ron
        return { hand: [...state.hands[seat]!, tileOnOffer(state)], 
            tsumo: false, 
            melds: state.melds[seat]!, 
            roundWind: state.roundWind, 
            seatWind: ["E", "S", "W", "N"][seat]! as Tile, 
            winningTile: tileOnOffer(state),
            roundYaku: roundYaku,
            roundYakuman: roundYakuman,
            dora: { dora: doraCount, ura: uraCount, red: akadoraCount }
         };
    }
}

function markMissedWins(state: RoundState, callers: number[]): RoundState {
    // For 巡内フリテン, every player who waits for that tile but isn't in callers gets passedRon = true.
    let playerWaits: Tile[][] = [];
    for (let i = 0; i < state.hands.length; i++) {
        playerWaits.push(waits(state.hands[i]!, state.melds[i]!.length, state.table.quadChiitoi));
    }
    const tile = indexToTile(tileToIndex(tileOnOffer(state)));
    const newPassedRon = state.passedRon.map((passed, index) => passed || playerWaits[index]!.includes(tile) && !callers.includes(index) && state.turn !== index);
    return { ...state, passedRon: newPassedRon };
}
