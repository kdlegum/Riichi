// Watch four random bots play a round. Run with:  npm run play
// or pick a seed:                                 npm run play -- 42
import type { Meld } from "./calls.js";
import { formatHand } from "./hand.js";
import { playRound, randomBot } from "./play.js";
import { createRng } from "./rng.js";
import { actingSeat, applyAction, startRound } from "./round.js";
import type { Tile } from "./tiles.js";

const seed = Number(process.argv[2] ?? Date.now() % 1_000_000);
const seats = ["East ", "South", "West ", "North"];

/** The hand, then each meld in brackets: 123m 55p [EEE] [456s] */
function formatSeat(hand: readonly Tile[], melds: readonly Meld[]): string {
  const sets = melds.map((meld) => `[${formatHand([meld.called, ...meld.consumed])}]`);
  return [formatHand(hand), ...sets].join(" ");
}

const { state: final, log } = playRound(seed, randomBot(createRng(seed)));

// Go through the log again one action at a time, printing each turn.
console.log(`Seed ${seed}\n`);
let state = startRound(seed);
for (const action of log) {
  const seat = actingSeat(state);
  const next = applyAction(state, action);
  const table = formatSeat(next.hands[seat]!, next.melds[seat]!);
  if (action.type === "discard") {
    const drew = state.phase === "discard" ? `drew ${state.hands[seat]!.at(-1)!.padEnd(3)}` : "        ";
    console.log(`${seats[seat]}  ${drew}  threw ${action.tile.padEnd(3)}  ${table}`);
  } else if (action.type === "pon" || action.type === "chi") {
    const { called, from } = next.melds[seat]!.at(-1)!;
    console.log(`${seats[seat]}  ${action.type.toUpperCase()} ${called} from ${seats[from]!.trim()}`);
  }
  state = next;
}

console.log("\nDiscards (called tiles have moved to the caller's melds)");
final.discards.forEach((pond, i) => console.log(`${seats[i]}  ${pond.join(" ")}`));

const { result } = final;
if (result?.type === "tsumo") {
  const { winner } = result;
  console.log(`\n${seats[winner]!.trim()} wins by tsumo: ${formatSeat(final.hands[winner]!, final.melds[winner]!)}`);
} else {
  console.log("\nThe wall ran out. Nobody won.");
}
