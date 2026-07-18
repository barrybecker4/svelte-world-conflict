import type { StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';

const BUCKET_SIZE = 128;

export type Entity = UnitState | StructureState;

export function isUnit(entity: Entity): entity is UnitState {
    return 'orders' in entity;
}

/**
 * Rebuilt once per tick; answers "entities near (x, y)" queries for targeting,
 * separation, and area damage without O(n^2) scans.
 */
export class SpatialHash {
    private buckets = new Map<number, Entity[]>();
    private readonly colCount: number;

    constructor(worldWidth: number) {
        this.colCount = Math.max(1, Math.ceil(worldWidth / BUCKET_SIZE));
    }

    private key(x: number, y: number): number {
        const col = Math.max(0, Math.floor(x / BUCKET_SIZE));
        const row = Math.max(0, Math.floor(y / BUCKET_SIZE));
        return row * this.colCount + col;
    }

    insert(entity: Entity): void {
        const k = this.key(entity.x, entity.y);
        const bucket = this.buckets.get(k);
        if (bucket) bucket.push(entity);
        else this.buckets.set(k, [entity]);
    }

    /** Visit all entities within `radius` of (x, y). Return false from visit to stop early. */
    forEachInRadius(x: number, y: number, radius: number, visit: (entity: Entity, distSq: number) => boolean | void): void {
        const minCol = Math.floor((x - radius) / BUCKET_SIZE);
        const maxCol = Math.floor((x + radius) / BUCKET_SIZE);
        const minRow = Math.floor((y - radius) / BUCKET_SIZE);
        const maxRow = Math.floor((y + radius) / BUCKET_SIZE);
        const r2 = radius * radius;
        for (let row = minRow; row <= maxRow; row++) {
            for (let col = minCol; col <= maxCol; col++) {
                if (col < 0 || row < 0) continue;
                const bucket = this.buckets.get(row * this.colCount + col);
                if (!bucket) continue;
                for (const entity of bucket) {
                    const dx = entity.x - x;
                    const dy = entity.y - y;
                    const d2 = dx * dx + dy * dy;
                    if (d2 <= r2) {
                        if (visit(entity, d2) === false) return;
                    }
                }
            }
        }
    }

    /** Nearest enemy entity within radius, deterministic tie-break by id. */
    findNearestEnemy(x: number, y: number, radius: number, owner: number): Entity | null {
        let best: Entity | null = null;
        let bestD2 = Infinity;
        this.forEachInRadius(x, y, radius, (entity, d2) => {
            if (entity.owner === owner) return;
            if (d2 < bestD2 || (d2 === bestD2 && best !== null && entity.id < best.id)) {
                bestD2 = d2;
                best = entity;
            }
        });
        return best;
    }
}

export function buildSpatialHash(state: WarfrontState): SpatialHash {
    const hash = new SpatialHash(state.arena.width);
    for (const id of Object.keys(state.units)) {
        hash.insert(state.units[id]!);
    }
    for (const id of Object.keys(state.structures)) {
        hash.insert(state.structures[id]!);
    }
    return hash;
}
