import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { ArenaState, Mine } from '#lib/game/entities/gameTypes.js';
import type { MineZone } from '#lib/game/maps/arenaDefs.js';
import { findNearestLand, isWorldLand } from '#lib/game/maps/grid.js';

const MINE_MIN_SEPARATION = 90;
/** Guaranteed mines near each spawn so every player can open with extractors. */
const SPAWN_MINES = 2;
const SPAWN_MINE_DIST = 130;

export function placeArenaMines(
    arena: ArenaState,
    mineZones: readonly MineZone[],
    rng: RandomNumberGenerator
): Mine[] {
    const { width, height } = arena;
    const mines: Mine[] = [];
    let mineSeq = 1;

    const tryAddMine = (x: number, y: number): boolean => {
        const clamped = findNearestLand(
            arena,
            Math.min(width - 40, Math.max(40, x)),
            Math.min(height - 40, Math.max(40, y))
        );
        if (!isWorldLand(arena, clamped.x, clamped.y)) return false;
        for (const m of mines) {
            const dx = m.x - clamped.x;
            const dy = m.y - clamped.y;
            if (dx * dx + dy * dy < MINE_MIN_SEPARATION * MINE_MIN_SEPARATION) return false;
        }
        mines.push({ id: `mine_${mineSeq++}`, x: clamped.x, y: clamped.y, extractorId: null });
        return true;
    };

    for (const spawn of arena.spawns) {
        let placed = 0;
        let attempts = 0;
        while (placed < SPAWN_MINES && attempts < 30) {
            attempts++;
            const angle = rng.next() * Math.PI * 2;
            const dist = SPAWN_MINE_DIST * (0.8 + rng.next() * 0.5);
            if (tryAddMine(spawn.x + Math.cos(angle) * dist, spawn.y + Math.sin(angle) * dist)) {
                placed++;
            }
        }
    }

    for (const zone of mineZones) {
        const zcx = zone.fx * width;
        const zcy = zone.fy * height;
        const radius = zone.fr * width;
        let placed = 0;
        let attempts = 0;
        while (placed < zone.count && attempts < 40) {
            attempts++;
            const angle = rng.next() * Math.PI * 2;
            const dist = Math.sqrt(rng.next()) * radius;
            if (tryAddMine(zcx + Math.cos(angle) * dist, zcy + Math.sin(angle) * dist)) {
                placed++;
            }
        }
    }

    return mines;
}
