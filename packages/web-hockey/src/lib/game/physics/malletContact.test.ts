import { describe, expect, it } from 'vitest';
import {
    effectiveMalletVelocity,
    findWinningMalletHit,
    moveMallet,
    speculateMalletHit,
    sweepMalletMove
} from '#lib/game/physics/malletContact.js';
import { createInitialState } from '#lib/game/state/WebHockeyStateFactory.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { MalletState, PuckState } from '#lib/game/entities/gameTypes.js';

function baseState() {
    const state = createInitialState(
        'mallet-1',
        [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#0f0', isAI: true }
        ],
        { tableSize: 2, scoreTo: 7, puckFriction: 'normal' }
    );
    state.phase = 'playing';
    return state;
}

describe('findWinningMalletHit', () => {
    it('picks the higher closing-speed mallet', () => {
        const puck: PuckState = { x: 0, y: 0, vx: 0, vy: 0 };
        const slow: MalletState = {
            slotIndex: 0,
            x: -WEB_HOCKEY_CONSTANTS.MALLET_RADIUS,
            y: 0,
            vx: 100,
            vy: 0,
            active: true
        };
        const fast: MalletState = {
            slotIndex: 1,
            x: WEB_HOCKEY_CONSTANTS.MALLET_RADIUS,
            y: 0,
            vx: -400,
            vy: 0,
            active: true
        };
        const hit = findWinningMalletHit(
            puck,
            [slow, fast],
            WEB_HOCKEY_CONSTANTS.PUCK_RADIUS,
            WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
        );
        expect(hit?.slotIndex).toBe(1);
        expect(hit!.closingSpeed).toBeGreaterThan(0);
    });

    it('skips inactive mallets', () => {
        const puck: PuckState = { x: 0, y: 0, vx: 0, vy: 0 };
        const inactive: MalletState = {
            slotIndex: 0,
            x: -WEB_HOCKEY_CONSTANTS.MALLET_RADIUS,
            y: 0,
            vx: 500,
            vy: 0,
            active: false
        };
        const hit = findWinningMalletHit(
            puck,
            [inactive],
            WEB_HOCKEY_CONSTANTS.PUCK_RADIUS,
            WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
        );
        expect(hit).toBeNull();
    });
});

describe('speculateMalletHit', () => {
    it('matches moveMallet puck outcome for a tunneling flick', () => {
        const auth = baseState();
        const m = auth.mallets[0]!;
        const sumR = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS + WEB_HOCKEY_CONSTANTS.PUCK_RADIUS;
        auth.puck.x = m.x + sumR + 40;
        auth.puck.y = m.y;
        auth.puck.vx = 0;
        auth.puck.vy = 0;

        const from = { x: m.x, y: m.y };
        const toX = auth.puck.x + 30;
        const toY = m.y;
        const velocity = { vx: 900, vy: 0 };

        const predicted = speculateMalletHit(auth, 0, from, toX, toY, velocity);
        expect(predicted).not.toBeNull();
        expect(predicted!.closing).toBeGreaterThan(0);

        const authority = baseState();
        authority.mallets[0]!.x = from.x;
        authority.mallets[0]!.y = from.y;
        authority.puck = { ...auth.puck };
        const closing = moveMallet(authority, 0, toX, toY, velocity);
        expect(closing).toBeCloseTo(predicted!.closing, 5);
        expect(authority.puck.x).toBeCloseTo(predicted!.puck.x, 5);
        expect(authority.puck.y).toBeCloseTo(predicted!.puck.y, 5);
        expect(authority.puck.vx).toBeCloseTo(predicted!.puck.vx, 5);
        expect(authority.puck.vy).toBeCloseTo(predicted!.puck.vy, 5);
        expect(auth.puck.x).toBe(m.x + sumR + 40);
    });

    it('returns null when not playing', () => {
        const state = baseState();
        state.phase = 'faceoff';
        const m = state.mallets[0]!;
        expect(speculateMalletHit(state, 0, { x: m.x, y: m.y }, m.x + 10, m.y, { vx: 1, vy: 0 })).toBeNull();
    });
});

describe('sweepMalletMove', () => {
    it('cannot tunnel through the puck on a long flick', () => {
        const state = baseState();
        const m = state.mallets[0]!;
        const sumR = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS + WEB_HOCKEY_CONSTANTS.PUCK_RADIUS;
        state.puck.x = m.x + sumR + 50;
        state.puck.y = m.y;
        state.puck.vx = 0;
        state.puck.vy = 0;
        m.vx = 900;
        m.vy = 0;
        const closing = sweepMalletMove(state.puck, m, state.puck.x + 40, m.y, state.table);
        expect(closing).toBeGreaterThan(0);
        expect(state.puck.vx).toBeGreaterThan(0);
    });
});

describe('press-and-hold jumps (#291)', () => {
    it('a jump sample with ~0 reported velocity still drives the puck hard', () => {
        const state = baseState();
        const m = state.mallets[0]!;
        state.puck.x = m.x;
        state.puck.y = m.y - 80;
        state.puck.vx = 0;
        state.puck.vy = 0;

        moveMallet(state, 0, m.x, m.y - 140, { vx: 0, vy: 0 }, true);

        expect(Math.hypot(state.puck.vx, state.puck.vy)).toBeGreaterThan(300);
        expect(state.lastTouchSlot).toBe(0);
    });

    it('never leaves the mallet overlapping a puck that is already moving away', () => {
        const state = baseState();
        const m = state.mallets[0]!;
        const sumR = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS + WEB_HOCKEY_CONSTANTS.PUCK_RADIUS;
        state.puck.x = m.x;
        state.puck.y = m.y - sumR - 5;
        // Fast away from the mallet: closing speed is below the contact tolerance.
        state.puck.vx = 0;
        state.puck.vy = -800;

        moveMallet(state, 0, m.x, m.y - 30, { vx: 0, vy: -50 }, true);

        const d = Math.hypot(state.puck.x - m.x, state.puck.y - m.y);
        expect(d).toBeGreaterThanOrEqual(sumR - 1e-6);
    });

    it('caps the effective mallet speed', () => {
        const v = effectiveMalletVelocity(1000, 0, 1 / 30);
        expect(Math.hypot(v.vx, v.vy)).toBeCloseTo(WEB_HOCKEY_CONSTANTS.MAX_MALLET_SPEED, 6);
    });

    it('keeps the reported velocity when it is faster than the displacement', () => {
        expect(effectiveMalletVelocity(1, 0, 1 / 30, { vx: 400, vy: 0 })).toEqual({ vx: 400, vy: 0 });
    });
});
