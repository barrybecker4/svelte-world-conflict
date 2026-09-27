import { describe, expect, it, vi } from 'vitest';
import { SOUNDS } from '$lib/client/audio/sounds';
import { applyMatchUpdateEffects } from '$lib/client/gameSession/matchEffects';
import { computeMatchVision } from '$lib/client/gameSession/MatchSession';
import { makeTestState } from '$lib/game/state/testStateFactory';

function sinks() {
    return {
        playSound: vi.fn(),
        setBuildHum: vi.fn(),
        toast: vi.fn(),
        now: vi.fn(() => 1000)
    };
}

describe('applyMatchUpdateEffects', () => {
    it('shows result overlay immediately when joining a finished match', () => {
        const next = makeTestState(2);
        next.phase = 'finished';
        next.winnerId = 0;

        const outcome = applyMatchUpdateEffects(null, next, 0, sinks(), { lastAt: 0 });

        expect(outcome.showResultOverlayImmediate).toBe(true);
        expect(outcome.clearGhosts).toBe(true);
        expect(outcome.scheduleResultOverlay).toBeNull();
    });

    it('schedules victory overlay and clears ghosts when the match just finished', () => {
        const prev = makeTestState(2);
        prev.phase = 'playing';
        const next = structuredClone(prev);
        next.phase = 'finished';
        next.winnerId = 0;

        const s = sinks();
        const outcome = applyMatchUpdateEffects(prev, next, 0, s, { lastAt: 0 });

        expect(outcome.clearGhosts).toBe(true);
        expect(outcome.scheduleResultOverlay).toEqual({ won: true });
        expect(s.setBuildHum).toHaveBeenCalledWith(false);
        expect(s.playSound).toHaveBeenCalledWith(SOUNDS.EXPLOSION_LARGE);
    });

    it('schedules defeat overlay when another player won', () => {
        const prev = makeTestState(2);
        prev.phase = 'playing';
        const next = structuredClone(prev);
        next.phase = 'finished';
        next.winnerId = 1;

        const outcome = applyMatchUpdateEffects(prev, next, 0, sinks(), { lastAt: 0 });
        expect(outcome.scheduleResultOverlay).toEqual({ won: false });
    });

    it('toasts and warns when the local player is eliminated mid-match', () => {
        const prev = makeTestState(2);
        prev.phase = 'playing';
        const next = structuredClone(prev);
        next.players[0]!.eliminated = true;
        next.players[0]!.finishPlace = 4;
        next.phase = 'playing';

        const s = sinks();
        const outcome = applyMatchUpdateEffects(prev, next, 0, s, { lastAt: 0 });

        expect(outcome.justEliminated).toBe(true);
        expect(outcome.scheduleResultOverlay).toBeNull();
        expect(s.playSound).toHaveBeenCalledWith(SOUNDS.WARNING);
        expect(s.toast).toHaveBeenCalledWith(
            expect.objectContaining({
                message: 'Your HQ has fallen — 4th place',
                variant: 'warning'
            })
        );
    });

    it('throttles repeated fire (tracer) sounds', () => {
        const prev = makeTestState(2);
        prev.phase = 'playing';
        prev.tick = 10;
        const next = structuredClone(prev);
        next.tick = 11;
        next.tracers = [
            { id: 't1', fromX: 0, fromY: 0, toX: 10, toY: 10, ticksRemaining: 2, style: 'kinetic' }
        ];

        const s = sinks();
        const throttle = { lastAt: 0 };
        s.now.mockReturnValue(500);
        applyMatchUpdateEffects(prev, next, 0, s, throttle);
        expect(s.playSound).toHaveBeenCalledWith(SOUNDS.FIRE);
        expect(throttle.lastAt).toBe(500);

        s.playSound.mockClear();
        s.now.mockReturnValue(600);
        applyMatchUpdateEffects(prev, next, 0, s, throttle);
        expect(s.playSound).not.toHaveBeenCalledWith(SOUNDS.FIRE);

        s.now.mockReturnValue(700);
        applyMatchUpdateEffects(prev, next, 0, s, throttle);
        expect(s.playSound).toHaveBeenCalledWith(SOUNDS.FIRE);
    });

    it('plays lightning sound for Storm Colossus tracers', () => {
        const prev = makeTestState(2);
        prev.phase = 'playing';
        prev.tick = 10;
        const next = structuredClone(prev);
        next.tick = 11;
        next.tracers = [
            { id: 't1', fromX: 0, fromY: 0, toX: 10, toY: 10, ticksRemaining: 4, style: 'lightning' }
        ];

        const s = sinks();
        applyMatchUpdateEffects(prev, next, 0, s, { lastAt: 0 });
        expect(s.playSound).toHaveBeenCalledWith(SOUNDS.LIGHTNING);
        expect(s.playSound).not.toHaveBeenCalledWith(SOUNDS.FIRE);
    });
});

describe('computeMatchVision', () => {
    it('returns null when fog is off', () => {
        const state = makeTestState(2, { fogOfWar: false });
        expect(computeMatchVision(state, 0)).toBeNull();
    });

    it('returns null for spectating (eliminated) players', () => {
        const state = makeTestState(2, { fogOfWar: true });
        state.players[0]!.eliminated = true;
        expect(computeMatchVision(state, 0)).toBeNull();
    });

    it('returns null when the match is finished so the end state is fully visible', () => {
        const state = makeTestState(2, { fogOfWar: true });
        state.phase = 'finished';
        expect(computeMatchVision(state, 0)).toBeNull();
    });

    it('returns a vision grid for a living local player with fog on', () => {
        const state = makeTestState(2, { fogOfWar: true });
        const vision = computeMatchVision(state, 0);
        expect(vision).not.toBeNull();
        expect(vision!.cols).toBeGreaterThan(0);
        expect(vision!.rows).toBeGreaterThan(0);
    });
});
