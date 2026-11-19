import { describe, expect, it } from 'vitest';
import { beginFaceoff } from '#lib/game/simulation/faceoff.js';
import { simulateTick } from '#lib/game/simulation/tick.js';
import { createInitialState } from '#lib/game/state/WebHockeyStateFactory.js';
import { malletHomePosition } from '#lib/game/table/buildTable.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';

function playingState() {
    const state = createInitialState(
        'tick-life',
        [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#0f0', isAI: true }
        ],
        { tableSize: 2, scoreTo: 7, puckFriction: 'normal' }
    );
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    return state;
}

describe('beginFaceoff', () => {
    it('resets puck to center, clears lastTouch, and homes mallets', () => {
        const state = playingState();
        state.puck.x = 50;
        state.puck.y = -40;
        state.puck.vx = 200;
        state.puck.vy = -100;
        state.lastTouchSlot = 0;
        state.mallets[0]!.x = 20;
        state.mallets[0]!.y = 30;

        beginFaceoff(state);

        expect(state.phase).toBe('faceoff');
        expect(state.lastTouchSlot).toBeNull();
        expect(state.puck.x).toBe(state.table.centerX);
        expect(state.puck.y).toBe(state.table.centerY);
        expect(Math.hypot(state.puck.vx, state.puck.vy)).toBeCloseTo(
            WEB_HOCKEY_CONSTANTS.FACEOFF_DRIFT_SPEED,
            5
        );
        const home = malletHomePosition(state.table, 0, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);
        expect(state.mallets[0]!.x).toBeCloseTo(home.x, 5);
        expect(state.mallets[0]!.y).toBeCloseTo(home.y, 5);
        expect(state.faceoffTicksRemaining).toBeGreaterThan(0);
    });
});

describe('simulateTick phases', () => {
    it('countdown reaches faceoff when ticks hit zero', () => {
        const state = playingState();
        state.phase = 'countdown';
        state.countdownTicksRemaining = 1;
        simulateTick(state);
        expect(state.phase).toBe('faceoff');
        expect(state.tick).toBe(1);
    });

    it('faceoff reaches playing when freeze ends', () => {
        const state = playingState();
        state.phase = 'faceoff';
        state.faceoffTicksRemaining = 1;
        simulateTick(state);
        expect(state.phase).toBe('playing');
    });

    it('finished early-returns without advancing physics', () => {
        const state = playingState();
        state.phase = 'finished';
        state.puck.vx = 400;
        const x = state.puck.x;
        simulateTick(state);
        expect(state.puck.x).toBe(x);
        expect(state.tick).toBe(0);
    });
});
