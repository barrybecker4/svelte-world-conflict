import { describe, expect, it } from 'vitest';
import {
    computeStateUpdateEffects,
    didPhaseJustFinish,
    formatCountdownText,
    isPlayerSpectating
} from './tankBattleSession';
import type { TankBattleState, TankState } from '$lib/game/entities/gameTypes';

function minimalState(overrides: Partial<TankBattleState> = {}): TankBattleState {
    return {
        phase: 'playing',
        bullets: [],
        eliminated: [],
        tanks: [],
        players: [],
        walls: [],
        arenaWidth: 800,
        arenaHeight: 600,
        tick: 0,
        ...overrides
    } as TankBattleState;
}

describe('tankBattleSession', () => {
    it('detects spectating when local tank is dead', () => {
        const tanks: Record<number, TankState> = {
            0: { slotIndex: 0, alive: false } as TankState
        };
        expect(isPlayerSpectating(0, tanks)).toBe(true);
        expect(isPlayerSpectating(null, tanks)).toBe(false);
        expect(isPlayerSpectating(1, tanks)).toBe(false);
    });

    it('formats countdown text', () => {
        expect(formatCountdownText('playing', undefined, Date.now())).toBe('');
        expect(formatCountdownText('countdown', Date.now() + 2500, Date.now())).toBe('3');
        expect(formatCountdownText('countdown', 1000, 1000)).toBe('GO!');
    });

    it('detects phase finish transition', () => {
        expect(didPhaseJustFinish('playing', 'finished')).toBe(true);
        expect(didPhaseJustFinish('finished', 'finished')).toBe(false);
    });

    it('computes fire sound and finish effects', () => {
        const seen = new Set<number>();
        const prev = minimalState({ phase: 'playing', bullets: [] });
        const next = minimalState({ phase: 'finished', bullets: [{ id: 'b1' } as never] });

        const effects = computeStateUpdateEffects(prev, next, seen);
        expect(effects.playFireSound).toBe(true);
        expect(effects.justFinished).toBe(true);
    });
});
