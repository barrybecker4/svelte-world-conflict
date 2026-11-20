import { describe, expect, it } from 'vitest';
import { reduceWebHockey } from '#lib/game/actions/reduce.js';
import { createInitialState } from '#lib/game/state/WebHockeyStateFactory.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';

function twoHumanOneAi() {
    return createInitialState(
        'reduce-1',
        [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#0f0', isAI: false },
            { slotIndex: 2, name: 'C', color: '#00f', isAI: true }
        ],
        { tableSize: 3, scoreTo: 7, puckFriction: 'normal' }
    );
}

describe('reduceWebHockey', () => {
    it('idleTimeout finishes the match', () => {
        const state = twoHumanOneAi();
        state.phase = 'playing';
        const seq = state.actionSeq;
        reduceWebHockey(state, { type: 'idleTimeout' });
        expect(state.phase).toBe('finished');
        expect(state.endReason).toBe('idle_timeout');
        expect(state.winnerId).toBeUndefined();
        expect(state.actionSeq).toBe(seq + 1);
    });

    it('rejects malletSample when finished', () => {
        const state = twoHumanOneAi();
        state.phase = 'finished';
        const home = state.mallets[0]!;
        reduceWebHockey(state, {
            type: 'malletSample',
            slotIndex: 0,
            x: home.x + 40,
            y: home.y,
            vx: 100,
            vy: 0
        });
        expect(state.mallets[0]!.x).toBe(home.x);
        expect(state.mallets[0]!.y).toBe(home.y);
    });

    it('accepts malletSample while playing and moves the mallet', () => {
        const state = twoHumanOneAi();
        state.phase = 'playing';
        const startX = state.mallets[0]!.x;
        const startY = state.mallets[0]!.y;
        // Small move: the reported velocity is faster than the displacement, so it is kept.
        const targetX = startX + 3;
        const targetY = startY - 1;
        reduceWebHockey(state, {
            type: 'malletSample',
            slotIndex: 0,
            x: targetX,
            y: targetY,
            vx: 200,
            vy: -50
        });
        expect(state.mallets[0]!.x).not.toBe(startX);
        expect(state.mallets[0]!.vx).toBe(200);
    });

    it('hits with the jump rate when a press-and-hold sample reports no velocity (#291)', () => {
        const state = twoHumanOneAi();
        state.phase = 'playing';
        const m = state.mallets[0]!;
        reduceWebHockey(state, {
            type: 'malletSample',
            slotIndex: 0,
            x: m.x + 60,
            y: m.y,
            vx: 0,
            vy: 0
        });
        expect(m.vx).toBeGreaterThan(500);
    });

    it('tickFrame advances tick via simulateTick', () => {
        const state = twoHumanOneAi();
        state.phase = 'countdown';
        state.countdownTicksRemaining = 1;
        const tick = state.tick;
        reduceWebHockey(state, { type: 'tickFrame' });
        expect(state.tick).toBe(tick + 1);
        expect(state.phase).toBe('faceoff');
    });

    it('resign of penultimate human leaves the other human as winner when AI gone', () => {
        const state = createInitialState(
            'reduce-2',
            [
                { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'B', color: '#0f0', isAI: false }
            ],
            { tableSize: 2, scoreTo: 7, puckFriction: 'normal' }
        );
        state.phase = 'playing';
        reduceWebHockey(state, { type: 'resign', slotIndex: 1 });
        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(0);
        expect(state.table.goals.find(g => g.slotIndex === 1)?.sealed).toBe(true);
    });

    it('malletSample can emit mallet SFX on hard contact', () => {
        const state = twoHumanOneAi();
        state.phase = 'playing';
        const m = state.mallets[0]!;
        state.puck.x = m.x + WEB_HOCKEY_CONSTANTS.MALLET_RADIUS + WEB_HOCKEY_CONSTANTS.PUCK_RADIUS - 2;
        state.puck.y = m.y;
        state.puck.vx = 0;
        state.puck.vy = 0;
        reduceWebHockey(state, {
            type: 'malletSample',
            slotIndex: 0,
            x: state.puck.x + 40,
            y: m.y,
            vx: 900,
            vy: 0
        });
        expect(state.lastTouchSlot).toBe(0);
        expect(state.sfxEvents.some(e => e.kind === 'mallet')).toBe(true);
    });
});
