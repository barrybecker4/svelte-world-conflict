import { describe, expect, it, vi } from 'vitest';
import { SOUNDS } from '#lib/client/audio/sounds.js';
import {
    applyMatchUpdateEffects,
    HQ_ALERT_COOLDOWN_MS,
    STRUCTURE_ALERT_COOLDOWN_MS
} from '#lib/client/gameSession/matchEffects.js';
import { computeMatchVision } from '#lib/client/gameSession/MatchSession.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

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
        expect(outcome.hqUnderAttack).toBe(false);
    });

    it('alerts on the first local HQ HP drop, skips hits inside 12 seconds, and alerts again after', () => {
        const prev = makeTestState(2);
        prev.phase = 'playing';
        const hq = Object.values(prev.structures).find(s => s.type === 'hq' && s.owner === 0)!;
        const alert = { lastAt: 0 };
        const s = sinks();

        const first = structuredClone(prev);
        first.structures[hq.id]!.hp = hq.hp - 10;
        const firstOutcome = applyMatchUpdateEffects(prev, first, 0, s, { lastAt: 0 }, alert);

        expect(firstOutcome.hqUnderAttack).toBe(true);
        expect(alert.lastAt).toBe(1000);
        expect(s.playSound).toHaveBeenCalledTimes(1);
        expect(s.playSound).toHaveBeenCalledWith(SOUNDS.WARNING);
        expect(s.toast).toHaveBeenCalledWith(
            expect.objectContaining({
                message: 'HQ under attack. Press F to jump home.',
                variant: 'warning',
                duration: 6000
            })
        );

        s.playSound.mockClear();
        s.toast.mockClear();
        s.now.mockReturnValue(1000 + HQ_ALERT_COOLDOWN_MS - 1);
        const second = structuredClone(first);
        second.structures[hq.id]!.hp -= 10;
        const secondOutcome = applyMatchUpdateEffects(first, second, 0, s, { lastAt: 0 }, alert);

        expect(secondOutcome.hqUnderAttack).toBe(false);
        expect(s.playSound).not.toHaveBeenCalled();
        expect(s.toast).not.toHaveBeenCalled();
        expect(alert.lastAt).toBe(1000);

        s.now.mockReturnValue(1000 + HQ_ALERT_COOLDOWN_MS);
        const third = structuredClone(second);
        third.structures[hq.id]!.hp -= 10;
        const thirdOutcome = applyMatchUpdateEffects(second, third, 0, s, { lastAt: 0 }, alert);

        expect(thirdOutcome.hqUnderAttack).toBe(true);
        expect(s.playSound).toHaveBeenCalledTimes(1);
        expect(s.playSound).toHaveBeenCalledWith(SOUNDS.WARNING);
        expect(alert.lastAt).toBe(1000 + HQ_ALERT_COOLDOWN_MS);
    });

    it('does not raise the HQ alert for non-HQ damage or another commander HQ', () => {
        const prev = makeTestState(2);
        prev.phase = 'playing';
        const hq = Object.values(prev.structures).find(s => s.type === 'hq' && s.owner === 0)!;
        const plant = structuredClone(hq);
        plant.id = 'plant';
        plant.type = 'powerPlant';
        prev.structures[plant.id] = plant;

        const damagedPlant = structuredClone(prev);
        damagedPlant.structures[plant.id]!.hp -= 10;
        const plantAlert = { lastAt: 0 };
        const plantOutcome = applyMatchUpdateEffects(prev, damagedPlant, 0, sinks(), { lastAt: 0 }, plantAlert);

        expect(plantOutcome.hqUnderAttack).toBe(false);
        expect(plantAlert.lastAt).toBe(0);

        const damagedEnemy = structuredClone(prev);
        const enemyHq = Object.values(damagedEnemy.structures).find(s => s.type === 'hq' && s.owner === 1)!;
        enemyHq.hp -= 10;
        const enemyAlert = { lastAt: 0 };
        const enemySinks = sinks();
        const enemyOutcome = applyMatchUpdateEffects(prev, damagedEnemy, 0, enemySinks, { lastAt: 0 }, enemyAlert);

        expect(enemyOutcome.hqUnderAttack).toBe(false);
        expect(enemySinks.playSound).not.toHaveBeenCalledWith(SOUNDS.WARNING);
        expect(enemySinks.toast).not.toHaveBeenCalled();
        expect(enemyAlert.lastAt).toBe(0);
    });

    it('alerts once per window when an outlying structure is raided off screen', () => {
        const prev = makeTestState(2);
        prev.phase = 'playing';
        const hq = Object.values(prev.structures).find(s => s.type === 'hq' && s.owner === 0)!;
        prev.structures.mex = { ...structuredClone(hq), id: 'mex', type: 'extractor', x: 900, y: 700 };
        const alert = { lastAt: 0 };
        const s = sinks();

        const first = structuredClone(prev);
        first.structures.mex!.hp -= 10;
        const firstOutcome = applyMatchUpdateEffects(prev, first, 0, s, { lastAt: 0 }, { lastAt: 0 }, alert);

        expect(firstOutcome.hqUnderAttack).toBe(false);
        expect(firstOutcome.structureUnderAttack).toEqual({ x: 900, y: 700 });
        expect(s.playSound).toHaveBeenCalledWith(SOUNDS.WARNING);
        expect(s.toast).toHaveBeenCalledWith(
            expect.objectContaining({
                message: 'Mass Extractor under attack. Press G to jump there.',
                variant: 'warning'
            })
        );

        s.toast.mockClear();
        s.now.mockReturnValue(1000 + STRUCTURE_ALERT_COOLDOWN_MS - 1);
        const second = structuredClone(first);
        delete second.structures.mex;
        const secondOutcome = applyMatchUpdateEffects(first, second, 0, s, { lastAt: 0 }, { lastAt: 0 }, alert);
        expect(secondOutcome.structureUnderAttack).toBeNull();
        expect(s.toast).not.toHaveBeenCalled();

        s.now.mockReturnValue(1000 + STRUCTURE_ALERT_COOLDOWN_MS);
        const thirdOutcome = applyMatchUpdateEffects(first, second, 0, s, { lastAt: 0 }, { lastAt: 0 }, alert);
        expect(thirdOutcome.structureUnderAttack).toEqual({ x: 900, y: 700 });
        expect(s.toast).toHaveBeenCalledWith(
            expect.objectContaining({ message: 'Mass Extractor destroyed. Press G to jump there.' })
        );
    });

    it('skips the structure alert when the raid is already on screen', () => {
        const prev = makeTestState(2);
        prev.phase = 'playing';
        const hq = Object.values(prev.structures).find(s => s.type === 'hq' && s.owner === 0)!;
        prev.structures.mex = { ...structuredClone(hq), id: 'mex', type: 'extractor' };
        const next = structuredClone(prev);
        next.structures.mex!.hp -= 10;
        const alert = { lastAt: 0 };
        const s = { ...sinks(), isInView: vi.fn(() => true) };

        const outcome = applyMatchUpdateEffects(prev, next, 0, s, { lastAt: 0 }, { lastAt: 0 }, alert);

        expect(outcome.structureUnderAttack).toBeNull();
        expect(s.toast).not.toHaveBeenCalled();
        expect(alert.lastAt).toBe(0);
    });

    it('throttles repeated fire (tracer) sounds', () => {
        const prev = makeTestState(2);
        prev.phase = 'playing';
        prev.tick = 10;
        const next = structuredClone(prev);
        next.tick = 11;
        next.tracers = [{ id: 't1', fromX: 0, fromY: 0, toX: 10, toY: 10, ticksRemaining: 2, style: 'kinetic' }];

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
        next.tracers = [{ id: 't1', fromX: 0, fromY: 0, toX: 10, toY: 10, ticksRemaining: 4, style: 'lightning' }];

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
