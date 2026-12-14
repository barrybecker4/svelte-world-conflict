import { describe, expect, it } from 'vitest';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import { reduceSnake } from './reduce';

const players: Player[] = [
    { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
    { slotIndex: 1, name: 'B', color: '#0f0', isAI: true, difficulty: 'easy' }
];

describe('reduceSnake', () => {
    it('rejects turns outside playing or when snake is dead', () => {
        const state = createInitialState('sn-turn-gate', players, {
            boardPreset: 'small',
            totalRounds: 1
        });
        const before = state.snakes[0]!.heading;
        reduceSnake(state, { type: 'turn', slotIndex: 0, direction: 1 });
        expect(state.snakes[0]!.heading).toBe(before);

        state.phase = 'playing';
        state.snakes[0]!.alive = false;
        reduceSnake(state, { type: 'turn', slotIndex: 0, direction: 1 });
        expect(state.snakes[0]!.heading).toBe(before);
    });

    it('allows resign during countdown and playing', () => {
        const countdown = createInitialState('sn-resign-cd', players, {
            boardPreset: 'small',
            totalRounds: 1
        });
        expect(countdown.phase).toBe('countdown');
        reduceSnake(countdown, { type: 'resign', slotIndex: 0 });
        expect(countdown.snakes[0]!.alive).toBe(false);

        const playing = createInitialState('sn-resign-play', players, {
            boardPreset: 'small',
            totalRounds: 1
        });
        playing.phase = 'playing';
        reduceSnake(playing, { type: 'resign', slotIndex: 0 });
        expect(playing.snakes[0]!.alive).toBe(false);
        expect(playing.phase).toBe('finished');
    });

    it('idleTimeout finishes without winners or round credit', () => {
        const state = createInitialState('sn-idle', players, {
            boardPreset: 'small',
            totalRounds: 3
        });
        state.matchWinnerIds = [0];
        state.roundWinnerId = 0;
        state.roundWins[0] = 1;
        state.roundWins[1] = 0;
        reduceSnake(state, { type: 'idleTimeout' });
        expect(state.phase).toBe('finished');
        expect(state.endReason).toBe('idle_timeout');
        expect(state.matchWinnerIds).toBeUndefined();
        expect(state.roundWinnerId).toBeUndefined();
        expect(state.roundWins[0]).toBe(0);
        expect(state.roundWins[1]).toBe(0);
    });

    it('tickFrame advances tick without bumping actionSeq', () => {
        const state = createInitialState('sn-tick-frame', players, {
            boardPreset: 'small',
            totalRounds: 1
        });
        const seq = state.actionSeq;
        const tick = state.tick;
        reduceSnake(state, { type: 'tickFrame' });
        expect(state.tick).toBe(tick + 1);
        expect(state.actionSeq).toBe(seq);
    });

    it('non-tick actions bump actionSeq', () => {
        const state = createInitialState('sn-seq', players, {
            boardPreset: 'small',
            totalRounds: 1
        });
        state.phase = 'playing';
        const seq = state.actionSeq;
        reduceSnake(state, { type: 'turn', slotIndex: 0, direction: 1 });
        expect(state.actionSeq).toBe(seq + 1);
    });
});
