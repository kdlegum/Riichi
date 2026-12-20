// Deal a round and print it. Run with:  npm run deal
// or pick a seed:                      npm run deal -- 42
import { deal } from "./deal.js";
import { formatHand } from "./hand.js";
import { buildWall } from "./wall.js";

const seed = Number(process.argv[2] ?? Date.now() % 1_000_000);
const { hands, liveWall, deadWall } = deal(buildWall(seed));
const seats = ["East ", "South", "West ", "North"];

console.log(`Seed ${seed}\n`);
hands.forEach((hand, i) => console.log(`${seats[i]}  ${formatHand(hand)}`));
console.log(`\nDora indicator: ${deadWall[4]}`);
console.log(`Tiles left to draw: ${liveWall.length}`);
