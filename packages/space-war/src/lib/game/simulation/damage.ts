import { consumeLastAttacker } from '#lib/game/simulation/collisions.js';

export function awardKillOnDestroy(
    state: import('#lib/game/entities/gameTypes.js').SpaceWarState,
    victimSlot: number
): void {
    const attacker = consumeLastAttacker(victimSlot);
    if (attacker === null || attacker === victimSlot) return;
    const killer = state.players.find(p => p.slotIndex === attacker);
    if (killer) killer.kills++;
}
