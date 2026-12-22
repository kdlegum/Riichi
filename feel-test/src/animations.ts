// YOUR FILE. Everything here works already, but nothing moves: tiles just jump
// to where they belong. Make each one feel good.
//
// The one tool you need is GSAP's `gsap.to(thing, { ...where to end up, duration, ease })`.
// It changes the numbers on `thing` a little every frame until they arrive. That's a "tween".
// `duration` is in seconds. `ease` is the speed curve: try "power2.out", "back.out" and "none".
//
// `await gsap.to(...)` waits for the tween to finish. The game waits for the
// function you're in, so slow animations make the whole game slow.
//
// Ease names and a playground: https://gsap.com/docs/v3/Eases
import gsap from "gsap";
import type { Container } from "pixi.js";
import type { Spot } from "./layout";
import type { TileView } from "./tile-view";

/** 1. A tile leaves a hand and lands in the pond. Start here. */
export async function discardTile(tile: TileView, to: Spot): Promise<void> {
  tile.place(to);
  // Try replacing that line with:
  //   await gsap.to(tile, { ...to, duration: 0.25, ease: "power2.out" });
}

/** 2. A new tile arrives in a hand. It's already waiting a little way from `to`. */
export async function drawTile(tile: TileView, to: Spot): Promise<void> {
  tile.place(to);
}

/** 3. Your finger goes down on a tile (`up` is true), or leaves it without discarding (false). */
export function liftTile(tile: TileView, home: Spot, up: boolean): void {
  tile.y = up ? home.y - 24 : home.y;
}

/** 4. After a discard, the rest of the hand slides over to close the gap. tiles[i] goes to spots[i]. */
export async function closeGap(tiles: TileView[], spots: Spot[]): Promise<void> {
  tiles.forEach((tile, i) => tile.place(spots[i]!));
}

/**
 * 5. Somebody calls riichi. Several tweens one after another: look up `gsap.timeline()`.
 * `glow` is a sheet of light over the whole table and `banner` is the big word in the middle.
 * Both start invisible (alpha 0) and must end invisible. `table` is everything, if you want to shake it.
 */
export async function riichiFlash(glow: Container, banner: Container, table: Container): Promise<void> {
  glow.alpha = 0.5;
  banner.alpha = 1;
  await gsap.delayedCall(0.6, () => {}); // just wait a moment
  glow.alpha = 0;
  banner.alpha = 0;
}
