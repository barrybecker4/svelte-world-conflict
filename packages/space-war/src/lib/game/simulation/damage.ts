import { consumeLastAttacker } from '$lib/game/simulation/collisions';

export function awardKillOnDestroy(
    state: import('$lib/game/entities/gameTypes').SpaceWarState,
    victimSlot: number
): void {
    const attacker = consumeLastAttacker(victimSlot);
    if (attacker === null || attacker === victimSlot) return;
    const killer = state.players.find(p => p.slotIndex === attacker);
    if (killer) killer.kills++;
}
