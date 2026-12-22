// Where everything goes. Pure maths, no drawing.
//
// We pretend the screen is always 1600 x 720. main.ts scales the whole table to
// fit the real screen, so nothing else needs to know how big the phone is.

export const TABLE_WIDTH = 1600;
export const TABLE_HEIGHT = 720;

const CENTRE = { x: TABLE_WIDTH / 2, y: 312 };

/** A place a tile can be. x and y are the middle of the tile. */
export type Spot = {
  x: number;
  y: number;
  rotation: number; // in radians, 0 = upright
  size: number; // 1 = as big as a tile in your hand
};

// Turn a spot from seat 0's side of the table to another seat's side.
// Seat 1 sits on your right, seat 2 is opposite, seat 3 is on your left.
function forSeat(seat: number, offsetX: number, offsetY: number, size: number): Spot {
  const angle = (-Math.PI / 2) * seat;
  return {
    x: CENTRE.x + offsetX * Math.cos(angle) - offsetY * Math.sin(angle),
    y: CENTRE.y + offsetX * Math.sin(angle) + offsetY * Math.cos(angle),
    rotation: angle,
    size,
  };
}

/** Tile number `i` of a hand. The 14th tile (i = 13) sits a little apart: it's the drawn one. */
export function handSpot(seat: number, i: number): Spot {
  const gap = i === 13 ? 0.25 : 0;
  if (seat === 0) {
    return { x: TABLE_WIDTH / 2 + (i - 6.5 + gap) * 86, y: 654, rotation: 0, size: 1 };
  }
  return forSeat(seat, (i - 6.5 + gap) * 33, 280, 0.38);
}

/** Discard number `i` in front of a seat: rows of six. */
export function pondSpot(seat: number, i: number): Spot {
  const row = Math.min(Math.floor(i / 6), 2); // a long third row, like a real table
  const column = i - row * 6;
  return forSeat(seat, (column - 2.5) * 37, 132 + row * 49, 0.42);
}

/** Where a tile starts before it's drawn: just off the edge of that player's hand. */
export function wallSpot(seat: number): Spot {
  const spot = handSpot(seat, 13);
  return seat === 0 ? { ...spot, y: spot.y - 130 } : { ...spot, size: spot.size * 0.6 };
}
