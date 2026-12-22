// What a tile looks like on screen.
import { Container, Graphics, Sprite, Text, type Renderer, type Texture } from "pixi.js";
import { type Tile, TILE_KINDS, getSuit, isRed } from "../../src/tiles.js";
import type { Spot } from "./layout";

export const TILE_WIDTH = 84;
export const TILE_HEIGHT = 112;

const RED = "#c0322b";
const HONOR_FACES: Partial<Record<Tile, [string, string]>> = {
  E: ["東", "#1d2b28"], S: ["南", "#1d2b28"], W: ["西", "#1d2b28"], N: ["北", "#1d2b28"],
  F: ["發", "#1f7a43"], C: ["中", RED],
};
const SUIT_FACES = { m: ["萬", "#1d2b28"], p: ["筒", "#1f56a3"], s: ["索", "#1f7a43"] } as const;

const textures = new Map<Tile | "back", Texture>();

function label(text: string, size: number, colour: string, y: number): Text {
  const t = new Text({ text, style: { fontFamily: "sans-serif", fontWeight: "700", fontSize: size, fill: colour } });
  t.anchor.set(0.5);
  t.position.set(TILE_WIDTH / 2, y);
  return t;
}

function drawFace(tile: Tile | "back"): Container {
  const face = new Container();
  const body = new Graphics()
    .roundRect(0, 0, TILE_WIDTH, TILE_HEIGHT, 9).fill("#b9ab8a") // the darker edge at the bottom
    .roundRect(0, 0, TILE_WIDTH, TILE_HEIGHT - 6, 9).fill(tile === "back" ? "#d99a2b" : "#fbf7ea");
  face.addChild(body);
  if (tile === "back") return face;

  if (tile === "P") {
    body.roundRect(16, 18, TILE_WIDTH - 32, TILE_HEIGHT - 42, 5).stroke({ width: 4, color: "#5b7fb5" });
    return face;
  }
  const suit = getSuit(tile);
  if (suit === "honor") {
    const [text, colour] = HONOR_FACES[tile]!;
    face.addChild(label(text, 56, colour, 53));
  } else {
    const [text, suitColour] = SUIT_FACES[suit];
    face.addChild(label(tile[0]!, 52, isRed(tile) ? RED : suitColour, 34));
    face.addChild(label(text, 34, isRed(tile) || suit === "m" ? RED : suitColour, 80));
  }
  return face;
}

/**
 * Draw every kind of tile once and keep the pictures ("textures").
 * After this, showing a tile is just asking the GPU to stamp a picture, which is cheap.
 */
export function makeTileTextures(renderer: Renderer): void {
  for (const tile of [...TILE_KINDS, "5mr", "5pr", "5sr", "back"] as const) {
    const texture = renderer.generateTexture({
      target: drawFace(tile),
      resolution: 3,
      antialias: true,
      textureSourceOptions: { autoGenerateMipmaps: true }, // keeps the small discards from looking jagged
    });
    textures.set(tile, texture);
  }
}

/** One tile on the table. You can set (or animate) its x, y, rotation, size and alpha. */
export class TileView extends Container {
  readonly tile: Tile;
  readonly #picture: Sprite;

  constructor(tile: Tile, faceUp: boolean) {
    super();
    this.tile = tile;
    this.#picture = new Sprite(textures.get(faceUp ? tile : "back")!);
    this.#picture.anchor.set(0.5);
    this.addChild(this.#picture);
  }

  get size(): number {
    return this.scale.x;
  }
  set size(value: number) {
    this.scale.set(value);
  }

  turnFaceUp(): void {
    this.#picture.texture = textures.get(this.tile)!;
  }

  /** Jump straight to a spot, with no animation. */
  place(spot: Spot): void {
    this.x = spot.x;
    this.y = spot.y;
    this.rotation = spot.rotation;
    this.size = spot.size;
  }
}
