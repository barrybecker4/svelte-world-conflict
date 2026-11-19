import { describe, expect, it } from 'vitest';
import { cloneGameState } from './SplashSyncClient';
import type { SplashState } from '#lib/game/entities/gameTypes.js';

describe('cloneGameState', () => {
    it('isolates mutations from the original state', () => {
        const original = {
            actionSeq: 1,
            phase: 'playing',
            players: [{ slotIndex: 0, stealVolume: 3 }]
        } as SplashState;
        const copy = cloneGameState(original);
        copy.actionSeq = 9;
        copy.players[0]!.stealVolume = 99;
        expect(original.actionSeq).toBe(1);
        expect(original.players[0]!.stealVolume).toBe(3);
    });
});
