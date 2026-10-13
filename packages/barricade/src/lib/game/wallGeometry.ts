import { cloneEdges } from './edges';
import type { BarricadeState, Wall } from './types';

export function inWallBounds(wall: Wall): boolean {
    return wall.r >= 0 && wall.r <= 12 && wall.c >= 0 && wall.c <= 9;
}

export function wallOverlaps(state: BarricadeState, wall: Wall): boolean {
    if (wall.orientation === 'vertical') {
        return state.east[wall.r][wall.c] || state.east[wall.r + 1][wall.c];
    }
    return state.south[wall.r][wall.c] || state.south[wall.r][wall.c + 1];
}

export function wallCrosses(state: BarricadeState, wall: Wall): boolean {
    if (wall.orientation === 'vertical') {
        return state.south[wall.r][wall.c] && state.south[wall.r][wall.c + 1];
    }
    return state.east[wall.r][wall.c] && state.east[wall.r + 1][wall.c];
}

export function withWall(state: BarricadeState, wall: Wall): BarricadeState {
    const edges = cloneEdges(state);
    if (wall.orientation === 'vertical') {
        edges.east[wall.r][wall.c] = true;
        edges.east[wall.r + 1][wall.c] = true;
    } else {
        edges.south[wall.r][wall.c] = true;
        edges.south[wall.r][wall.c + 1] = true;
    }
    return {
        ...state,
        east: edges.east,
        south: edges.south,
        walls: [...state.walls, { ...wall, placedBy: state.currentPlayer }]
    };
}

export function allWallSlots(): Wall[] {
    const walls: Wall[] = [];
    for (let r = 0; r <= 12; r++) {
        for (let c = 0; c <= 9; c++) {
            walls.push({ orientation: 'vertical', r, c });
            walls.push({ orientation: 'horizontal', r, c });
        }
    }
    return walls;
}

export function setWallPresent(state: BarricadeState, wall: Wall, present: boolean): void {
    if (wall.orientation === 'vertical') {
        state.east[wall.r][wall.c] = present;
        state.east[wall.r + 1][wall.c] = present;
    } else {
        state.south[wall.r][wall.c] = present;
        state.south[wall.r][wall.c + 1] = present;
    }
}
