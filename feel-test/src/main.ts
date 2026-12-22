// The feel test: you (seat 0) against three random bots, using the engine from step 4.
// The engine decides what happens. animations.ts decides how it looks.
import gsap from "gsap";
import { Application, Container, Graphics, Text } from "pixi.js";
import { sortHand } from "../../src/hand.js";
import { randomBot } from "../../src/play.js";
import { createRng } from "../../src/rng.js";
import { type RoundState, applyAction, legalActions, startRound } from "../../src/round.js";
import type { Tile } from "../../src/tiles.js";
import { closeGap, discardTile, drawTile, liftTile, riichiFlash } from "./animations";
import { TABLE_HEIGHT, TABLE_WIDTH, handSpot, pondSpot, wallSpot } from "./layout";
import { TILE_HEIGHT, TILE_WIDTH, TileView, makeTileTextures } from "./tile-view";

const ME = 0;
const BOT_THINKING_TIME = 0.35; // seconds

// --- Set up Pixi -----------------------------------------------------------

const app = new Application();
await app.init({
  background: "#1b5548",
  resizeTo: window,
  antialias: true,
  resolution: window.devicePixelRatio, // draw at the screen's real pixels, so it's sharp
  autoDensity: true,
});
document.body.prepend(app.canvas);
makeTileTextures(app.renderer);

const table = new Container();
app.stage.addChild(table);

const centre = new Graphics().roundRect(TABLE_WIDTH / 2 - 104, 312 - 104, 208, 208, 14).fill("#123c33");
const wallCount = new Text({ text: "", style: { fontFamily: "sans-serif", fontSize: 44, fontWeight: "700", fill: "#cfe6dc" } });
wallCount.anchor.set(0.5);
wallCount.position.set(TABLE_WIDTH / 2, 312);
const tileLayer = new Container();
// Drawn far bigger than the table so it still covers the edges of an odd-shaped screen.
const glow = new Graphics().rect(-TABLE_WIDTH, -TABLE_HEIGHT, TABLE_WIDTH * 3, TABLE_HEIGHT * 3).fill("#fff3c4");
const banner = new Text({
  text: "RIICHI",
  style: { fontFamily: "sans-serif", fontSize: 170, fontWeight: "900", fontStyle: "italic", fill: "#ffffff", stroke: { color: "#c0322b", width: 18 } },
});
banner.anchor.set(0.5);
banner.position.set(TABLE_WIDTH / 2, TABLE_HEIGHT / 2);
glow.alpha = banner.alpha = 0;
table.addChild(centre, wallCount, tileLayer, glow, banner);

// Scale the 1600 x 720 table to fit the screen, and centre it. The pivot is the
// middle of the table, so scaling or shaking it in an animation works from there.
table.pivot.set(TABLE_WIDTH / 2, TABLE_HEIGHT / 2);
function fitToScreen(): void {
  const { width, height } = app.screen;
  table.scale.set(Math.min(width / TABLE_WIDTH, height / TABLE_HEIGHT));
  table.position.set(width / 2, height / 2);
}
app.renderer.on("resize", fitToScreen);
fitToScreen();

// --- The game --------------------------------------------------------------

let state: RoundState;
let hands: TileView[][] = [];
let chooseTile: ((tile: TileView) => void) | null = null; // set while it's your turn to discard

const button = (id: string) => document.getElementById(id) as HTMLButtonElement;
const wait = (seconds: number) => new Promise<void>((done) => gsap.delayedCall(seconds, done));

function makeTile(tile: Tile, seat: number): TileView {
  const view = new TileView(tile, seat === ME);
  tileLayer.addChild(view);
  if (seat === ME) makeTouchable(view);
  return view;
}

// Finger down lifts the tile, finger up on the same tile discards it.
function makeTouchable(view: TileView): void {
  view.eventMode = "static"; // "this one listens for touches"
  view.cursor = "pointer";
  let pressed = false;
  const home = () => handSpot(ME, hands[ME]!.indexOf(view));
  view.on("pointerdown", () => {
    if (!chooseTile) return;
    pressed = true;
    liftTile(view, home(), true);
  });
  view.on("pointerup", () => {
    if (!pressed) return;
    pressed = false;
    if (chooseTile) chooseTile(view);
    else liftTile(view, home(), false);
  });
  view.on("pointerupoutside", () => {
    if (pressed) liftTile(view, home(), false);
    pressed = false;
  });
}

/** Wait for you to tap a tile (or the Tsumo button, which gives null). */
function yourChoice(): Promise<TileView | null> {
  const canWin = legalActions(state).some((action) => action.type === "tsumo");
  button("tsumo").hidden = !canWin;
  return new Promise((resolve) => {
    const finish = (choice: TileView | null) => {
      chooseTile = null;
      button("tsumo").hidden = true;
      resolve(choice);
    };
    chooseTile = finish;
    button("tsumo").onclick = () => finish(null);
  });
}

async function playRound(seed: number): Promise<void> {
  for (const old of tileLayer.removeChildren()) old.destroy({ children: true });
  state = startRound(seed);
  const bot = randomBot(createRng(seed));
  hands = state.hands.map((hand, seat) =>
    (seat === ME ? sortHand(hand) : hand).map((tile, i) => {
      const view = makeTile(tile, seat);
      view.place(handSpot(seat, i));
      return view;
    }),
  );

  while (state.phase !== "over") {
    const seat = state.turn;
    const hand = hands[seat]!;

    // Draw
    state = applyAction(state, { type: "draw" });
    wallCount.text = String(state.liveWall.length);
    const drawn = makeTile(state.hands[seat]!.at(-1)!, seat);
    drawn.place(wallSpot(seat));
    hand.push(drawn);
    await drawTile(drawn, handSpot(seat, 13));

    // Choose a discard, or win
    let chosen: TileView | null;
    if (seat === ME) {
      chosen = await yourChoice();
    } else {
      await wait(BOT_THINKING_TIME);
      const action = bot(legalActions(state));
      chosen = action.type === "discard" ? hand.find((view) => view.tile === action.tile)! : null;
    }
    if (!chosen) {
      state = applyAction(state, { type: "tsumo" });
      break;
    }

    // Discard
    state = applyAction(state, { type: "discard", tile: chosen.tile });
    hand.splice(hand.indexOf(chosen), 1);
    if (seat === ME) {
      const order = sortHand(hand.map((view) => view.tile));
      hand.sort((a, b) => order.indexOf(a.tile) - order.indexOf(b.tile));
    }
    gsap.killTweensOf(chosen); // stop the lift animation if it's still going
    chosen.eventMode = "none";
    chosen.turnFaceUp();
    tileLayer.addChild(chosen); // move it on top of the other tiles
    await Promise.all([
      discardTile(chosen, pondSpot(seat, state.discards[seat]!.length - 1)),
      closeGap(hand, hand.map((_, i) => handSpot(seat, i))),
    ]);
  }

  if (state.result?.type === "tsumo") hands[state.result.winner]!.forEach((view) => view.turnFaceUp());
  button("again").hidden = false;
  await new Promise<void>((next) => (button("again").onclick = () => next()));
  button("again").hidden = true;
}

// --- Buttons and the frame counter -----------------------------------------

let flashing = false;
button("riichi").onclick = async () => {
  if (flashing) return;
  flashing = true;
  await riichiFlash(glow, banner, table);
  flashing = false;
};
button("fullscreen").onclick = async () => {
  await document.documentElement.requestFullscreen();
  // Not in TypeScript's list yet, and desktop browsers refuse it, which is fine.
  await (screen.orientation as any).lock?.("landscape").catch(() => {});
};

// "worst" is the longest gap between two frames in the last second. A smooth
// 60 fps is about 17 ms. A gap over about 33 ms is a stutter you can see.
let frames = 0, worst = 0, since = performance.now();
app.ticker.add((ticker) => {
  frames++;
  worst = Math.max(worst, ticker.elapsedMS);
  const now = performance.now();
  if (now - since >= 1000) {
    const fps = Math.round((frames * 1000) / (now - since));
    document.getElementById("hud")!.textContent = `${fps} fps, worst ${Math.round(worst)} ms`;
    frames = worst = 0;
    since = now;
  }
});

// Add ?seed=42 to the address to get the same round every time.
let seed = Number(new URLSearchParams(location.search).get("seed") ?? Date.now() % 1_000_000);
while (true) await playRound(seed++);
