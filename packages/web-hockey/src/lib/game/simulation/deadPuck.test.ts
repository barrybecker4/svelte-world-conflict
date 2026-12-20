import { describe, expect, it } from 'vitest';
import { simulateTick } from '#lib/game/simulation/tick.js';
import { createInitialState } from '#lib/game/state/WebHockeyStateFactory.js';
import { DEAD_PUCK_TICKS, applyDeadPuckRule, isPuckInCrease, isPuckReachable } from '#lib/game/simulation/deadPuck.js';

function playingState(tableSize = 3) {
    const players = Array.from({ length: tableSize }, (_, i) => ({
        slotIndex: i,
        name: `P${i}`,
        color: '#fff',
        isAI: false
    }));
    const state = createInitialState('dead-puck', players, { tableSize, scoreTo: 7, puckFriction: 'normal' });
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    return state;
}

function parkOnGoalLine(state: ReturnType<typeof playingState>, slotIndex: number, along: number) {
    const g = state.table.goals.find(goal => goal.slotIndex === slotIndex)!;
    state.puck.x = g.midX + g.outwardX * along;
    state.puck.y = g.midY + g.outwardY * along;
    state.puck.vx = 0;
    state.puck.vy = 0;
    return g;
}

describe('dead-puck rule (#290)', () => {
    it('restarts with a face-off when the puck is stuck on a goal line, without scoring', () => {
        const state = playingState();
        parkOnGoalLine(state, 1, -4);
        state.lastTouchSlot = 0;
        expect(isPuckInCrease(state)).toBe(true);
        const scoresBefore = { ...state.scores };

        for (let i = 0; i < DEAD_PUCK_TICKS - 1; i++) simulateTick(state);
        expect(state.phase).toBe('playing');

        simulateTick(state);
        expect(state.phase).toBe('faceoff');
        expect(state.puck.x).toBe(state.table.centerX);
        expect(state.puck.y).toBe(state.table.centerY);
        expect(state.scores).toEqual(scoresBefore);
        expect(state.lastTouchSlot).toBeNull();
    });

    it('pushes an unreachable stopped puck toward the center', () => {
        const state = playingState();
        state.mallets[0]!.active = false;
        state.mallets[1]!.active = false;
        state.mallets[2]!.active = false;
        state.puck.x = state.table.centerX + 100;
        state.puck.y = state.table.centerY;
        state.puck.vx = 0;
        state.puck.vy = 0;
        state.puckStillTicks = DEAD_PUCK_TICKS - 1;

        expect(isPuckReachable(state)).toBe(false);
        expect(applyDeadPuckRule(state)).toBe('nudge');
        expect(state.puck.vx).toBeLessThan(0);
        expect(state.puckStillTicks).toBe(0);
    });

    it('nudges a stopped puck in a reachable zone after DEAD_PUCK_TICKS (#507)', () => {
        const state = playingState(2);
        state.puck.x = state.table.centerX + 40;
        state.puck.y = state.table.centerY;
        state.puck.vx = 0;
        state.puck.vy = 0;
        expect(isPuckInCrease(state)).toBe(false);
        expect(isPuckReachable(state)).toBe(true);

        for (let i = 0; i < DEAD_PUCK_TICKS - 1; i++) {
            expect(applyDeadPuckRule(state)).toBe('none');
        }
        expect(state.puckStillTicks).toBe(DEAD_PUCK_TICKS - 1);

        expect(applyDeadPuckRule(state)).toBe('nudge');
        expect(state.puck.vx).toBeLessThan(0);
        expect(state.puckStillTicks).toBe(0);
        expect(state.lastTouchSlot).toBeNull();
    });

    it('keeps nudging if the puck stops again while still reachable', () => {
        const state = playingState(2);
        state.puck.x = state.table.centerX + 40;
        state.puck.y = state.table.centerY;
        state.puck.vx = 0;
        state.puck.vy = 0;
        state.puckStillTicks = DEAD_PUCK_TICKS - 1;
        expect(isPuckReachable(state)).toBe(true);

        expect(applyDeadPuckRule(state)).toBe('nudge');
        state.puck.vx = 0;
        state.puck.vy = 0;
        state.puckStillTicks = DEAD_PUCK_TICKS - 1;
        expect(applyDeadPuckRule(state)).toBe('nudge');
    });

    it('resets the timer whenever the puck is moving', () => {
        const state = playingState();
        parkOnGoalLine(state, 1, -4);
        for (let i = 0; i < DEAD_PUCK_TICKS - 1; i++) applyDeadPuckRule(state);
        state.puck.vx = 100;
        applyDeadPuckRule(state);
        expect(state.puckStillTicks).toBe(0);
    });
});
