import type { Player, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/WarfrontStateFactory.js';

export function makeTestPlayer(slotIndex: number, isAI = false): Player {
    return {
        slotIndex,
        teamId: slotIndex,
        name: `P${slotIndex}`,
        color: '#3b82f6',
        isAI,
        eliminated: false,
        unitsBuilt: 0,
        unitsLost: 0,
        unitsKilled: 0,
        structuresBuilt: 0,
        structuresLost: 0,
        structuresKilled: 0
    };
}

export function makeTestState(playerCount = 2, settings?: Parameters<typeof createInitialState>[2]): WarfrontState {
    const players = Array.from({ length: playerCount }, (_, i) => makeTestPlayer(i));
    return createInitialState('test-game', players, settings);
}
