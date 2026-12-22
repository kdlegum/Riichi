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
import { playRound, randomBot, replay, type Bot } from "./play.js";
import { createRng } from "./rng.js";
import { applyAction, legalActions, startRound, type Action } from "./round.js";
import { buildWall } from "./wall.js";

const SEED = 2026;

/** Draws, then discards the first tile it's offered. Never calls tsumo. */
const neverWinsBot: Bot = (actions) => actions.find((action) => action.type !== "tsumo")!;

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
    expect(state.result).toEqual({ type: "exhaustiveDraw" });
    expect(state.liveWall).toEqual([]);
    // 70 tiles to draw, and each one is followed by a discard.
    expect(log).toHaveLength(140);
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

  it("never loses or invents a tile, over 50 random rounds", () => {
    for (let seed = 0; seed < 50; seed++) {
      const { state } = playRound(seed, randomBot(createRng(seed)));
      const everything = [
        ...state.hands.flat(),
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
    const { log } = playRound(SEED, randomBot(createRng(1)));
    expect(replay(SEED, [])).toEqual(startRound(SEED));
    const partway = replay(SEED, log.slice(0, 10));
    expect(partway.discards.flat()).toHaveLength(5);
    expect(partway.turn).toBe(1);
  });
});
