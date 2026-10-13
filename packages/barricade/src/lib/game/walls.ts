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

/** Shape-valid slots the player can target; may still violate the 4-path rule. */
export function aimableWallSlots(state: BarricadeState): Wall[] {
    if (state.phase !== 'wall' || state.winner !== null) return [];
    return allWallSlots().filter(wall => wallShapeIssue(state, wall) === null);
}

export function wallIssueMessage(issue: WallIssue): string {
    switch (issue) {
        case 'paths':
            return "Would block a player's path to home";
        case 'overlap':
            return 'A wall is already here';
        case 'cross':
            return 'Walls cannot cross';
        case 'bounds':
            return 'Wall is out of bounds';
    }
}
