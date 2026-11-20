import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state/TankBattleStateFactory.js';
import { tankBattleDurableCheckpointKey } from './durableCheckpoint';

function playingState() {
    const state = createInitialState('tb-ckpt', 'arena-classic', [
        { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
        { slotIndex: 1, name: 'B', color: '#00f', isAI: false }
    ]);
    state.phase = 'playing';
    return state;
}

describe('tankBattleDurableCheckpointKey (#275)', () => {
    it('changes when a wall is destroyed', () => {
        const state = playingState();
        const before = tankBattleDurableCheckpointKey(state);
        state.walls[0]!.destroyed = true;
        expect(tankBattleDurableCheckpointKey(state)).not.toBe(before);
    });

    it('changes when a tank is eliminated', () => {
        const state = playingState();
        const before = tankBattleDurableCheckpointKey(state);
        state.tanks[1]!.alive = false;
        expect(tankBattleDurableCheckpointKey(state)).not.toBe(before);
    });

    it('ignores movement and wall damage that does not destroy', () => {
        const state = playingState();
        const before = tankBattleDurableCheckpointKey(state);
        state.tanks[0]!.x += 40;
        state.walls[0]!.health -= 10;
        expect(tankBattleDurableCheckpointKey(state)).toBe(before);
    });
});
