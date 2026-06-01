export const TILE_VOID = 0;
export const TILE_FLOOR = 1;
export const TILE_WALL = 2;
export const TILE_DOOR = 3;

export const GRID_WIDTH = 80;
export const GRID_HEIGHT = 80;
export const GRID_GROW_STEP = 40;

export const SIDE_OFFSETS: Array<{ dx: number; dy: number; side: 'n' | 's' | 'e' | 'w' }> = [
    { dx: 0, dy: -1, side: 'n' },
    { dx: 0, dy: 1, side: 's' },
    { dx: 1, dy: 0, side: 'e' },
    { dx: -1, dy: 0, side: 'w' }
];
