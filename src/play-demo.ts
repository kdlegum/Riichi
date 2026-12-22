// Watch four random bots play a round. Run with:  npm run play
// or pick a seed:                                 npm run play -- 42
import { formatHand } from "./hand.js";
import { playRound, randomBot } from "./play.js";
import { createRng } from "./rng.js";
import { applyAction, startRound } from "./round.js";

const seed = Number(process.argv[2] ?? Date.now() % 1_000_000);
const seats = ["East ", "South", "West ", "North"];

const { state: final, log } = playRound(seed, randomBot(createRng(seed)));

// Go through the log again one action at a time, printing each turn.
console.log(`Seed ${seed}\n`);
let state = startRound(seed);
for (const action of log) {
  const seat = state.turn;
  const next = applyAction(state, action);
  if (action.type === "discard") {
    const drawn = state.hands[seat]!.at(-1)!;
    console.log(`${seats[seat]}  drew ${drawn.padEnd(3)}  threw ${action.tile.padEnd(3)}  ${formatHand(next.hands[seat]!)}`);
  }
  state = next;
}

console.log("\nDiscards");
final.discards.forEach((pond, i) => console.log(`${seats[i]}  ${pond.join(" ")}`));

const { result } = final;
if (result?.type === "tsumo") {
  console.log(`\n${seats[result.winner]!.trim()} wins by tsumo: ${formatHand(final.hands[result.winner]!)}`);
} else {
  console.log("\nThe wall ran out. Nobody won.");
}
