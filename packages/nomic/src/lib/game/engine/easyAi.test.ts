import { describe, it, expect } from 'vitest';
import { createNewGameRecord } from '$lib/game/initialState';
import { PLAYER_COLORS } from '$lib/game/constants';
import { runEasyAiUntilIdle } from '$lib/game/engine/easyAi';

describe('easyAi', () => {
    it('makes an easy AI proposal when it is an AI turn', () => {
        const roster = [{ kind: 'human' as const }, { kind: 'ai' as const }, { kind: 'ai' as const }];
        const g = createNewGameRecord('g1', 'Host', 0, 3, PLAYER_COLORS, roster);
        g.status = 'ACTIVE';
        const ids = g.players.filter((p) => p.name).map((p) => p.id);
        g.nomic.turn.turnOrder = ids;
        g.nomic.turn.currentIndex = 1;

        const now = Date.now();
        runEasyAiUntilIdle(g, now);

        expect(g.nomic.activeProposal !== null || g.activity.some((a) => a.message.includes('Motion'))).toBe(
            true
        );
    });
});
