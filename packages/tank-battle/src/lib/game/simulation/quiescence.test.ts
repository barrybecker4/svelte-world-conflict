import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state/TankBattleStateFactory.js';
import { isTankBattleQuiescent } from './quiescence';

describe('isTankBattleQuiescent', () => {
    it('is false during countdown', () => {
        const state = createInitialState('tb-q', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#00f', isAI: false }
        ]);
        expect(isTankBattleQuiescent(state)).toBe(false);
    });

    it('is true for idle human players in playing phase', () => {
        const state = createInitialState('tb-q', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#00f', isAI: false }
        ]);
        state.phase = 'playing';
        expect(isTankBattleQuiescent(state)).toBe(true);
    });

    it('is false while a short tap is latched for the next tick', () => {
        const state = createInitialState('tb-q', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#00f', isAI: false }
        ]);
        state.phase = 'playing';
        state.tanks[0]!.controlLatch = { thrust: 'forwards' };
        expect(isTankBattleQuiescent(state)).toBe(false);
    });

    it('is false when bullets are in flight', () => {
        const state = createInitialState('tb-q', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#00f', isAI: false }
        ]);
        state.phase = 'playing';
        state.bullets = [
            {
                id: 'b-1',
                x: 100,
                y: 100,
                vx: 5,
                vy: 0,
                ownerId: 0,
                age: 0
            }
        ];
        expect(isTankBattleQuiescent(state)).toBe(false);
    });

    it('is false when a live AI player remains', () => {
        const state = createInitialState('tb-q', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'Bot', color: '#00f', isAI: true }
        ]);
        state.phase = 'playing';
        expect(isTankBattleQuiescent(state)).toBe(false);
    });

    it('is false when a tank is moving or steered', () => {
        const state = createInitialState('tb-q', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#00f', isAI: false }
        ]);
        state.phase = 'playing';
        state.tanks[0]!.control.steer = 'left';
        expect(isTankBattleQuiescent(state)).toBe(false);

        state.tanks[0]!.control = { steer: 'straight', thrust: 'parked' };
        state.tanks[0]!.control.thrust = 'forwards';
        expect(isTankBattleQuiescent(state)).toBe(false);

        state.tanks[0]!.control = { steer: 'straight', thrust: 'parked' };
        state.tanks[0]!.vx = 3;
        expect(isTankBattleQuiescent(state)).toBe(false);
    });

    it('is false when fire is pending', () => {
        const state = createInitialState('tb-q', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#00f', isAI: false }
        ]);
        state.phase = 'playing';
        state.tanks[0]!.firePending = true;
        expect(isTankBattleQuiescent(state)).toBe(false);
    });

    it('is true when only fire cooldown remains', () => {
        const state = createInitialState('tb-q', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#00f', isAI: false }
        ]);
        state.phase = 'playing';
        state.tanks[0]!.fireCooldownRemaining = 5;
        expect(isTankBattleQuiescent(state)).toBe(true);
    });
});
