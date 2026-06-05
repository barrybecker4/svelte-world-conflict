import type { ExplorationMap, MapLocation } from '../../types';
import { graphOffset, type MapDirection } from '../directions/mapDirections';

export const GRID_STEP = 3;
export const MIN_NODE_DISTANCE = 1.0;

const BRANCH_DIRECTIONS: MapDirection[] = ['n', 'e', 's', 'w'];

export interface MapBounds {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
}

export function computeMapBounds(locations: MapLocation[], padding = 1.5): MapBounds {
    if (locations.length === 0) {
        return { minX: -1, maxX: 1, minY: -1, maxY: 1 };
    }
    const xs = locations.map((l) => l.x);
    const ys = locations.map((l) => l.y);
    return {
        minX: Math.min(...xs) - padding,
        maxX: Math.max(...xs) + padding,
        minY: Math.min(...ys) - padding,
        maxY: Math.max(...ys) + padding
    };
}

function locationDistance(a: Pick<MapLocation, 'x' | 'y'>, b: Pick<MapLocation, 'x' | 'y'>): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

function nudgeLocationFree(
    loc: MapLocation,
    map: ExplorationMap,
    others: MapLocation[]
): void {
    const startX = loc.x;
    const startY = loc.y;
    for (let ring = 1; ring <= 12; ring++) {
        for (const side of BRANCH_DIRECTIONS) {
            const dir = graphOffset(side, GRID_STEP);
            const nx = startX + dir.dx * ring;
            const ny = startY + dir.dy * ring;
            const hits = others.some(
                (o) => o.id !== loc.id && locationDistance(o, { x: nx, y: ny }) < MIN_NODE_DISTANCE
            );
            if (!hits) {
                map.locations[loc.id] = { ...loc, x: nx, y: ny };
                loc.x = nx;
                loc.y = ny;
                return;
            }
        }
    }
}

/** Push apart nodes that share coordinates or sit too close. */
export function separateOverlappingLocations(map: ExplorationMap): void {
    const sorted = Object.values(map.locations).sort((a, b) => a.id.localeCompare(b.id));
    for (let i = 0; i < sorted.length; i++) {
        const loc = sorted[i]!;
        const others = sorted.slice(0, i);
        const tooClose = others.some(
            (o) => locationDistance(o, loc) < MIN_NODE_DISTANCE
        );
        if (tooClose) {
            nudgeLocationFree(loc, map, sorted);
        }
    }
}

export function collidesWithExisting(
    map: ExplorationMap,
    x: number,
    y: number,
    excludeId?: string
): boolean {
    for (const loc of Object.values(map.locations)) {
        if (excludeId && loc.id === excludeId) continue;
        if (locationDistance(loc, { x, y }) < MIN_NODE_DISTANCE) return true;
    }
    return false;
}

export function autoPlaceLocation(
    map: ExplorationMap,
    connectFrom?: string,
    connectDirection?: MapDirection
): { x: number; y: number } {
    if (!connectFrom || !map.locations[connectFrom]) {
        const xs = Object.values(map.locations).map((l) => l.x);
        const maxX = xs.length ? Math.max(...xs) : 0;
        return { x: maxX + GRID_STEP, y: 0 };
    }
    const anchor = map.locations[connectFrom]!;
    const connectionCount = map.connections.filter(
        (c) => c.from === connectFrom || c.to === connectFrom
    ).length;
    const dir =
        connectDirection ??
        BRANCH_DIRECTIONS[connectionCount % BRANCH_DIRECTIONS.length]!;
    const offset = graphOffset(dir, GRID_STEP);
    return { x: anchor.x + offset.dx, y: anchor.y + offset.dy };
}
