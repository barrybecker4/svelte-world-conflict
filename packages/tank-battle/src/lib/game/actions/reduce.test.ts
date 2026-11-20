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

describe('short taps between ticks (#267)', () => {
    function playingState() {
        const state = createInitialState('tb-tap', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false }
        ]);
        state.phase = 'playing';
        return state;
    }

    it('moves the tank for one tick when thrust is pressed and released before the tick', () => {
        const state = playingState();
        const tank = state.tanks[0]!;
        const startX = tank.x;
        const startY = tank.y;

        reduceTankBattle(state, { type: 'thrust', slotIndex: 0, direction: 'forwards' });
        reduceTankBattle(state, { type: 'thrust', slotIndex: 0, direction: 'parked' });
        reduceTankBattle(state, { type: 'tickFrame' });

        expect(Math.hypot(tank.x - startX, tank.y - startY)).toBeGreaterThan(0);
        expect(tank.controlLatch).toBeUndefined();

        const afterTapX = tank.x;
        const afterTapY = tank.y;
        reduceTankBattle(state, { type: 'tickFrame' });
        expect(tank.x).toBe(afterTapX);
        expect(tank.y).toBe(afterTapY);
    });

    it('rotates the tank for one tick when steer is tapped between ticks', () => {
        const state = playingState();
        const tank = state.tanks[0]!;
        const startAngle = tank.angle;

        reduceTankBattle(state, { type: 'steer', slotIndex: 0, direction: 'left' });
        reduceTankBattle(state, { type: 'steer', slotIndex: 0, direction: 'straight' });
        reduceTankBattle(state, { type: 'tickFrame' });

        expect(tank.angle).toBeLessThan(startAngle);
        reduceTankBattle(state, { type: 'tickFrame' });
        expect(tank.angle).toBeCloseTo(startAngle - 0.12);
    });

    it('still fires when fire is tapped between ticks', () => {
        const state = playingState();

        reduceTankBattle(state, { type: 'fire', slotIndex: 0 });
        reduceTankBattle(state, { type: 'tickFrame' });

        expect(state.bullets.some(b => b.ownerId === 0)).toBe(true);
    });
});
