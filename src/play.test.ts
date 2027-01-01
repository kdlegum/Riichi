// Spec for src/play.ts. Do this one after round.ts. Your job: make these pass.
//
// A BOT is a function that gets the legal actions and picks one:
//
//   Bot = (actions: readonly Action[]) => Action
//
// (Real bots will also want to see the table. That comes in a later step.)
//
//   randomBot(rng)        returns a Bot that picks any legal action at random.
//                         Use the rng, not Math.random(), so games repeat.
//   playRound(seed, bot)  starts a round and keeps asking the bot for an
//                         action and applying it, until the round is over.
//                         The one bot plays all four seats.
//                         Returns { state, log }: the final state, and every
//                         action that was played, in order.
//   replay(seed, log)     rebuilds the state from only the seed and the log.
//
// The last one is the payoff: seed + log IS the game. Saved games, the replay
// viewer and the post-game review all come from this.
import { describe, expect, it } from "vitest";
import { meldTiles } from "./calls.js";
import { playRound, randomBot, replay, type Bot } from "./play.js";
import { createRng } from "./rng.js";
import { applyAction, legalActions, startRound, type Action } from "./round.js";
import { buildWall } from "./wall.js";

const SEED = 2026;

/** Draws and discards. Never wins, calls or kans, and always says noten. */
const neverWinsBot: Bot = (actions) =>
  actions.find((action) => action.type === "pass" || action.type === "draw" || action.type === "discard" || action.type === "declareNoten")!;

describe("randomBot", () => {
  const actions: Action[] = [
    { type: "discard", tile: "1m" },
    { type: "discard", tile: "E" },
    { type: "tsumo" },
  ];

  it("picks every action sooner or later, and nothing else", () => {
    const bot = randomBot(createRng(1));
    const picked = new Set(Array.from({ length: 200 }, () => bot(actions)));
    expect(picked).toEqual(new Set(actions));
  });

  it("makes the same choices for the same rng seed", () => {
    const a = randomBot(createRng(7));
    const b = randomBot(createRng(7));
    for (let i = 0; i < 20; i++) {
      expect(a(actions)).toEqual(b(actions));
    }
  });
});

describe("playRound", () => {
  it("plays until the wall runs out if nobody wins", () => {
    const { state, log } = playRound(SEED, neverWinsBot);
    expect(state.phase).toBe("over");
    expect(state.result).toMatchObject({ type: "exhaustiveDraw", tenpai: [false, false, false, false] });
    expect(state.liveWall).toEqual([]);
    // 70 tiles to draw, and each one is followed by a discard. (Passes and notens are extra.)
    expect(log.filter((action) => action.type !== "pass" && action.type !== "declareNoten")).toHaveLength(140);
    // 70 turns over 4 seats: East and South get one more than the others.
    expect(state.discards.map((pond) => pond.length)).toEqual([18, 18, 17, 17]);
  });

  it("only plays legal actions, and logs them in order", () => {
    const { log } = playRound(SEED, randomBot(createRng(1)));
    let state = startRound(SEED);
    for (const action of log) {
      expect(legalActions(state)).toContainEqual(action);
      state = applyAction(state, action);
    }
    expect(state.phase).toBe("over");
  });

  it("random bots call sometimes", () => {
    const { log } = playRound(SEED, randomBot(createRng(1)));
    const types = new Set(log.map((action) => action.type));
    expect(types).toContain("chi");
    expect(types).toContain("pon");
    expect(types).toContain("pass");
  });

  it("random bots make every kind of kan sooner or later", () => {
    const types = new Set<string>();
    for (let seed = 0; seed < 50; seed++) {
      const { log } = playRound(seed, randomBot(createRng(seed)));
      log.forEach((action) => types.add(action.type));
    }
    expect(types).toContain("closedKan");
    expect(types).toContain("openKan");
    expect(types).toContain("addedKan");
  });

  it("keeps the dead wall at 14 tiles, over 50 random rounds", () => {
    for (let seed = 0; seed < 50; seed++) {
      expect(playRound(seed, randomBot(createRng(seed))).state.deadWall).toHaveLength(14);
    }
  });

  it("keeps every hand the right size: 13 tiles, counting 3 for each meld", () => {
    const { log } = playRound(SEED, randomBot(createRng(1)));
    let state = startRound(SEED);
    for (const action of log) {
      state = applyAction(state, action);
      state.hands.forEach((hand, seat) => {
        // The player about to discard, or who just won, holds one extra.
        const extra = seat === state.turn && (state.phase === "discard" || state.phase === "discardAfterCall" || state.result?.type === "tsumo");
        expect(hand.length + 3 * state.melds[seat]!.length).toBe(extra ? 14 : 13);
      });
    }
  });

  it("never loses or invents a tile, over 50 random rounds", () => {
    for (let seed = 0; seed < 50; seed++) {
      const { state } = playRound(seed, randomBot(createRng(seed)));
      const everything = [
        ...state.hands.flat(),
        ...state.melds.flat().flatMap(meldTiles),
        ...state.discards.flat(),
        ...state.liveWall,
        ...state.deadWall,
      ];
      expect(everything.sort()).toEqual(buildWall(seed).sort());
    }
  });
});

describe("replay", () => {
  it("rebuilds the same final state from the seed and the log", () => {
    const { state, log } = playRound(SEED, randomBot(createRng(1)));
    expect(replay(SEED, log)).toEqual(state);
  });

  it("still works after saving the log as text and loading it back", () => {
    const { state, log } = playRound(SEED, randomBot(createRng(2)));
    const saved = JSON.stringify(log);
    expect(replay(SEED, JSON.parse(saved))).toEqual(state);
  });

  it("can stop partway, to see the table at any moment", () => {
    const { log } = playRound(SEED, neverWinsBot);
    expect(replay(SEED, [])).toEqual(startRound(SEED));
    const partway = replay(SEED, log.slice(0, 2)); // East draws, East discards
    expect(partway.discards.flat()).toHaveLength(1);
    expect(partway.liveWall).toHaveLength(69);
  });
});
