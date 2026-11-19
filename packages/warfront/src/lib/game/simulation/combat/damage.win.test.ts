import { describe, expect, it } from 'vitest';
import { applyDamageToStructure } from '#lib/game/simulation/combat/damage.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function makePlayingState(playerCount = 2): WarfrontState {
    const state = makeTestState(playerCount);
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    return state;
}

function hqOf(state: WarfrontState, owner: number) {
    return Object.values(state.structures).find(s => s.owner === owner && s.type === 'hq')!;
}

describe('HQ destruction win', () => {
    it('combat kill of enemy HQ eliminates them, explodes, and finishes the match', () => {
        const state = makePlayingState(2);
        const hq = hqOf(state, 1);
        const hp = hq.hp;

        applyDamageToStructure(state, hq, hp, 0);

        expect(state.structures[hq.id]).toBeUndefined();
        expect(state.players[1]!.eliminated).toBe(true);
        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(0);
        expect(state.explosions.some(e => e.size === 'large' && e.ticksRemaining >= 12)).toBe(true);
    });

    it('does not finish a 3-player match until only one remains', () => {
        const state = makePlayingState(3);
        applyDamageToStructure(state, hqOf(state, 1), 99999, 0);
        expect(state.phase).toBe('playing');
        expect(state.winnerId).toBeUndefined();
        applyDamageToStructure(state, hqOf(state, 2), 99999, 0);
        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(0);
    });

    it('records FFA places 3, 2, and 1 as commanders are eliminated', () => {
        const state = makePlayingState(3);
        applyDamageToStructure(state, hqOf(state, 0), 99999, 1);
        expect(state.phase).toBe('playing');
        expect(state.players[0]!.finishPlace).toBe(3);

        applyDamageToStructure(state, hqOf(state, 1), 99999, 2);
        expect(state.phase).toBe('finished');
        expect(state.players[0]!.finishPlace).toBe(3);
        expect(state.players[1]!.finishPlace).toBe(2);
        expect(state.players[2]!.finishPlace).toBe(1);
    });

    it('does not set finishPlace when a team match eliminates a commander', () => {
        const state = makePlayingState(2);
        state.gameplaySettings.matchMode = 'teams';
        applyDamageToStructure(state, hqOf(state, 0), 99999, 1);

        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(1);
        expect(state.players[0]!.finishPlace).toBeUndefined();
        expect(state.players[1]!.finishPlace).toBeUndefined();
    });
});
