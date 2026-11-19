import { describe, expect, it } from 'vitest';
import { NEUTRAL_TANK_CONTROL } from '#lib/game/constants/tankControl.js';
import { createInitialState } from '#lib/game/state/TankBattleStateFactory.js';
import { reduceTankBattle } from '#lib/game/actions/reduce.js';

describe('reduceTankBattle', () => {
    it('steer updates tank control without advancing tick', () => {
        const state = createInitialState('tb-reduce', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false }
        ]);
        state.phase = 'playing';
        const tickBefore = state.tick;

        reduceTankBattle(state, { type: 'steer', slotIndex: 0, direction: 'left' });

        expect(state.tanks[0]!.control.steer).toBe('left');
        expect(state.tick).toBe(tickBefore);
    });

    it('thrust updates tank control without advancing tick', () => {
        const state = createInitialState('tb-reduce', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false }
        ]);
        state.phase = 'playing';
        const tickBefore = state.tick;

        reduceTankBattle(state, { type: 'thrust', slotIndex: 0, direction: 'forwards' });

        expect(state.tanks[0]!.control.thrust).toBe('forwards');
        expect(state.tick).toBe(tickBefore);
    });

    it('fire sets firePending without advancing tick', () => {
        const state = createInitialState('tb-reduce', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false }
        ]);
        state.phase = 'playing';

        reduceTankBattle(state, { type: 'fire', slotIndex: 0 });

        expect(state.tanks[0]!.firePending).toBe(true);
    });

    it('ignores player actions when not playing', () => {
        const state = createInitialState('tb-reduce', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false }
        ]);
        expect(state.phase).toBe('countdown');

        reduceTankBattle(state, { type: 'steer', slotIndex: 0, direction: 'left' });

        expect(state.tanks[0]!.control).toEqual(NEUTRAL_TANK_CONTROL);
    });

    it('tickFrame advances simulation', () => {
        const state = createInitialState('tb-reduce', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false }
        ]);
        const ticksBefore = state.countdownTicksRemaining;

        reduceTankBattle(state, { type: 'tickFrame' });

        expect(state.countdownTicksRemaining).toBe(ticksBefore - 1);
        expect(state.tick).toBe(1);
    });
});
