import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
import type { ExplosionSpawn } from './drawExplosion';

export function collectNewEliminationExplosions(
    nextState: TankBattleState,
    seenEliminated: Set<number>
): ExplosionSpawn[] {
    const spawns: ExplosionSpawn[] = [];

    for (const slotIndex of nextState.eliminated) {
        if (seenEliminated.has(slotIndex)) continue;
        seenEliminated.add(slotIndex);

        const tank = nextState.tanks[slotIndex];
        const player = nextState.players.find(candidate => candidate.slotIndex === slotIndex);
        if (!tank || !player) continue;

        spawns.push({ x: tank.x, y: tank.y, color: player.color });
    }

    return spawns;
}
