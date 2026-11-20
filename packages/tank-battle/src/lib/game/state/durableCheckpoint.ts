import type { TankBattleState } from '#lib/game/entities/gameTypes.js';

/**
 * Irreversible match progress: destroyed walls and eliminated tanks only ever increase. The room
 * persists to DO storage whenever this changes, so a DO restart cannot bring back a destroyed wall.
 */
export function tankBattleDurableCheckpointKey(state: TankBattleState): string {
    const destroyedWalls = state.walls.filter(w => w.destroyed).length;
    const eliminated = Object.values(state.tanks).filter(t => !t.alive).length;
    return `${destroyedWalls}:${eliminated}:${state.phase}`;
}
