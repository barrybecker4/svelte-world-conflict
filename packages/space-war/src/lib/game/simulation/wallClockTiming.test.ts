import { describe, it, expect } from 'vitest';
import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { createInitialState } from '#lib/game/state/SpaceWarStateFactory.js';
import { simulateTick } from './tick.js';
import type { Player } from '#lib/game/entities/gameTypes.js';

describe('Wall-clock timing', () => {
    it('match clock tracks wall time despite delayed ticks', () => {
        const players: Player[] = [
            { userId: 'p1', displayName: 'Player 1', slotIndex: 0, name: 'Player 1', color: '#fff', isAI: false, kills: 0, deaths: 0 }
        ];
        const state = createInitialState('match-clock-test', players, {
            matchMinutes: 5,
            planetCount: 0
        });

        state.phase = 'playing';
        const startMs = 10000;
        state.matchStartAt = startMs;

        const expectedDurationMs = 5 * 60 * 1000;
        const expectedInitialTicks = Math.ceil(expectedDurationMs / SPACE_WAR_CONSTANTS.TICK_MS);
        expect(state.matchTicksRemaining).toBe(expectedInitialTicks);

        simulateTick(state, startMs + 100);
        const after100ms = Math.ceil((expectedDurationMs - 100) / SPACE_WAR_CONSTANTS.TICK_MS);
        expect(state.matchTicksRemaining).toBe(after100ms);

        simulateTick(state, startMs + 1000);
        const after1s = Math.ceil((expectedDurationMs - 1000) / SPACE_WAR_CONSTANTS.TICK_MS);
        expect(state.matchTicksRemaining).toBe(after1s);

        simulateTick(state, startMs + 9000);
        const after9s = Math.ceil((expectedDurationMs - 9000) / SPACE_WAR_CONSTANTS.TICK_MS);
        expect(state.matchTicksRemaining).toBe(after9s);

        const matchEndMs = startMs + expectedDurationMs;
        simulateTick(state, matchEndMs);
        expect(state.matchTicksRemaining).toBe(0);
        expect(state.phase).toBe('finished');
    });

    it('match clock advances correctly with 100ms tick intervals', () => {
        const players: Player[] = [
            { userId: 'p1', displayName: 'Player 1', slotIndex: 0, name: 'Player 1', color: '#fff', isAI: false, kills: 0, deaths: 0 }
        ];
        const state = createInitialState('delayed-tick-test', players, {
            matchMinutes: 1,
            planetCount: 0
        });

        state.phase = 'playing';
        const startMs = 20000;
        state.matchStartAt = startMs;

        const totalDurationMs = 60 * 1000;
        let currentMs = startMs;

        for (let i = 0; i < 600; i++) {
            currentMs += 100;
            simulateTick(state, currentMs);
            
            if (state.phase === 'finished') {
                break;
            }
        }

        expect(state.phase).toBe('finished');
        const elapsedMs = currentMs - startMs;
        expect(elapsedMs).toBeGreaterThanOrEqual(totalDurationMs);
        expect(elapsedMs).toBeLessThan(totalDurationMs + 150);
    });

    it('countdown tracks wall time despite delayed ticks', () => {
        const players: Player[] = [
            { userId: 'p1', displayName: 'Player 1', slotIndex: 0, name: 'Player 1', color: '#fff', isAI: false, kills: 0, deaths: 0 }
        ];
        const state = createInitialState('countdown-test', players, {
            matchMinutes: 5,
            planetCount: 0
        });

        state.phase = 'countdown';
        state.countdownTicksRemaining = SPACE_WAR_CONSTANTS.COUNTDOWN_SECONDS * SPACE_WAR_CONSTANTS.TICK_RATE_HZ;

        const startMs = 30000;

        simulateTick(state, startMs);
        expect(state.countdownStartAt).toBe(startMs);

        const countdownDurationMs = SPACE_WAR_CONSTANTS.COUNTDOWN_SECONDS * 1000;

        simulateTick(state, startMs + 100);
        const after100ms = Math.ceil((countdownDurationMs - 100) / SPACE_WAR_CONSTANTS.TICK_MS);
        expect(state.countdownTicksRemaining).toBe(after100ms);
        expect(state.phase).toBe('countdown');

        simulateTick(state, startMs + 1000);
        const after1s = Math.ceil((countdownDurationMs - 1000) / SPACE_WAR_CONSTANTS.TICK_MS);
        expect(state.countdownTicksRemaining).toBe(after1s);
        expect(state.phase).toBe('countdown');

        simulateTick(state, startMs + countdownDurationMs);
        expect(state.countdownTicksRemaining).toBe(0);
        expect(state.phase).toBe('playing');
        expect(state.matchStartAt).toBe(startMs + countdownDurationMs);
    });

    it('fallback to tick-based timing when no timestamp provided', () => {
        const players: Player[] = [
            { userId: 'p1', displayName: 'Player 1', slotIndex: 0, name: 'Player 1', color: '#fff', isAI: false, kills: 0, deaths: 0 }
        ];
        const state = createInitialState('fallback-test', players, {
            matchMinutes: 1,
            planetCount: 0
        });

        state.phase = 'playing';
        const initialTicks = state.matchTicksRemaining;

        simulateTick(state);
        expect(state.matchTicksRemaining).toBe(initialTicks - 1);

        simulateTick(state);
        expect(state.matchTicksRemaining).toBe(initialTicks - 2);
    });

    it('countdown falls back to tick-based timing when no timestamp provided', () => {
        const players: Player[] = [
            { userId: 'p1', displayName: 'Player 1', slotIndex: 0, name: 'Player 1', color: '#fff', isAI: false, kills: 0, deaths: 0 }
        ];
        const state = createInitialState('countdown-fallback-test', players, {
            matchMinutes: 5,
            planetCount: 0
        });

        state.phase = 'countdown';
        state.countdownTicksRemaining = SPACE_WAR_CONSTANTS.COUNTDOWN_SECONDS * SPACE_WAR_CONSTANTS.TICK_RATE_HZ;
        const initialTicks = state.countdownTicksRemaining;

        simulateTick(state);
        expect(state.countdownTicksRemaining).toBe(initialTicks - 1);

        simulateTick(state);
        expect(state.countdownTicksRemaining).toBe(initialTicks - 2);
    });
});
