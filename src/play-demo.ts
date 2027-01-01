// Watch four random bots play a round. Run with:  npm run play
// or pick a seed:                                 npm run play -- 42
import { meldTiles, type Meld } from "./calls.js";
import { countDora } from "./dora.js";
import { formatHand } from "./hand.js";
import { playRound, randomBot } from "./play.js";
import { createRng } from "./rng.js";
import { actingSeat, applyAction, doraIndicators, startRound, uraIndicators } from "./round.js";
import type { Tile } from "./tiles.js";

const seed = Number(process.argv[2] ?? Date.now() % 1_000_000);
const seats = ["East ", "South", "West ", "North"];

/** The hand, then each meld in brackets: 123m 55p [EEE] [456s] */
function formatSeat(hand: readonly Tile[], melds: readonly Meld[]): string {
  const sets = melds.map((meld) => `[${formatHand(meldTiles(meld))}]`);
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
  if (action.type === "discard" || action.type === "riichi") {
    const drew = state.phase === "discard" ? `drew ${state.hands[seat]!.at(-1)!.padEnd(3)}` : "        ";
    console.log(`${seats[seat]}  ${drew}  threw ${action.tile.padEnd(3)}  ${table}${action.type === "riichi" ? "  RIICHI" : ""}`);
  } else if (action.type === "pon" || action.type === "chi" || action.type === "openKan") {
    const name = action.type === "openKan" ? "KAN" : action.type.toUpperCase();
    console.log(`${seats[seat]}  ${name} ${state.discards[state.turn]!.at(-1)!} from ${seats[state.turn]!.trim()}`);
  } else if (action.type === "closedKan") {
    console.log(`${seats[seat]}  CLOSED KAN ${action.consumed[0]!}`);
  } else if (action.type === "addedKan") {
    console.log(`${seats[seat]}  ADDED KAN ${action.tile}`);
  }
  if (action.type === "ron") console.log(`${seats[seat]}  RON`);
  state = next;
}

console.log("\nDiscards (called tiles have moved to the caller's melds)");
final.discards.forEach((pond, i) => console.log(`${seats[i]}  ${pond.join(" ")}`));

const { result } = final;

console.log(`\nDora indicators: ${doraIndicators(final).join(" ")}`);

/** How many dora the winner has. Ura dora only count for a riichi. */
function formatDora(winner: number, ronTile: Tile[]): string {
  const tiles = [...final.hands[winner]!, ...final.melds[winner]!.flatMap(meldTiles), ...ronTile];
  const dora = `dora ${countDora(tiles, doraIndicators(final))}`;
  if (!final.riichi[winner]) return dora;
  const ura = uraIndicators(final);
  return `${dora}, ura ${countDora(tiles, ura)} (indicators ${ura.join(" ")})`;
}

if (result?.type === "tsumo") {
  const { winner } = result;
  console.log(`\n${seats[winner]!.trim()} wins by tsumo: ${formatSeat(final.hands[winner]!, final.melds[winner]!)}  ${formatDora(winner, [])}`);
} else if (result?.type === "ron") {
  for (const winner of result.winners) {
    const hand = formatSeat(final.hands[winner]!, final.melds[winner]!);
    console.log(`\n${seats[winner]!.trim()} wins by ron on ${seats[result.from]!.trim()}'s ${result.tile}: ${hand}  ${formatDora(winner, [result.tile])}`);
  }
} else if (result?.type === "abortiveDraw") {
  console.log(`\nThe round is a draw: ${result.reason}`);
} else if (result?.type === "exhaustiveDraw") {
  const names = (all: string[]) => (all.length === 0 ? "nobody" : all.map((name) => name.trim()).join(", "));
  console.log(`\nThe wall ran out. Tenpai: ${names(seats.filter((_, i) => result.tenpai[i]))}`);
  if (result.nagashiMangan.length > 0) console.log(`Nagashi mangan: ${names(result.nagashiMangan.map((i) => seats[i]!))}`);
}
