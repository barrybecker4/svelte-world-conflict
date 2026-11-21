import type { WarfrontState } from '#lib/game/entities/gameTypes.js';

/** Where a spectator's camera should go to watch a player: their HQ, else their army's centroid. */
export function playerViewPoint(state: WarfrontState, slot: number): { x: number; y: number } | null {
    for (const id in state.structures) {
        const s = state.structures[id]!;
        if (s.owner === slot && s.type === 'hq') return { x: s.x, y: s.y };
    }
    let sumX = 0;
    let sumY = 0;
    let count = 0;
    for (const id in state.units) {
        const u = state.units[id]!;
        if (u.owner !== slot) continue;
        sumX += u.x;
        sumY += u.y;
        count++;
    }
    return count > 0 ? { x: sumX / count, y: sumY / count } : null;
}
