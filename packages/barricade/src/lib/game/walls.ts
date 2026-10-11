import { pathPairCount } from './paths';
import { allWallSlots, inWallBounds, wallCrosses, wallOverlaps, withWall } from './wallGeometry';
import type { BarricadeState, Wall, WallIssue } from './types';

export { inWallBounds, setWallPresent, withWall } from './wallGeometry';

export function wallShapeIssue(state: BarricadeState, wall: Wall): WallIssue | null {
    if (!inWallBounds(wall)) return 'bounds';
    if (wallOverlaps(state, wall)) return 'overlap';
    if (wallCrosses(state, wall)) return 'cross';
    return null;
}

export function wallIssue(state: BarricadeState, wall: Wall): WallIssue | null {
    const shape = wallShapeIssue(state, wall);
    if (shape) return shape;
    const next = withWall(state, wall);
    if (pathPairCount(next, 0) < 4 || pathPairCount(next, 1) < 4) return 'paths';
    return null;
}

export function hasLegalWall(state: BarricadeState): boolean {
    for (const wall of allWallSlots()) {
        if (wallIssue(state, wall) === null) return true;
    }
    return false;
}

export function legalWalls(state: BarricadeState): Wall[] {
    if (state.phase !== 'wall' || state.winner !== null) return [];
    const walls: Wall[] = [];
    for (const wall of allWallSlots()) {
        if (wallIssue(state, wall) === null) walls.push(wall);
    }
    return walls;
}
