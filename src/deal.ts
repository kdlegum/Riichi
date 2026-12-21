import type { Tile } from "./tiles.js";

export interface Deal {
    hands: Tile[][];
    liveWall: Tile[];
    deadWall: Tile[];    
}

export function deal(wall: readonly Tile[]): Deal {
    const hands: Tile[][] = [wall.slice(0, 13), wall.slice(13, 26), wall.slice(26, 39), wall.slice(39, 52)];
    const deadWall: Tile[] = wall.slice(-14);
    const liveWall: Tile[] = wall.slice(52, -14);
    return { hands, liveWall, deadWall };
}