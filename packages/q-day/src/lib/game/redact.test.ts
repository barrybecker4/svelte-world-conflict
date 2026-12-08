import { describe, expect, it } from 'vitest';
import { createInitialState, activateCoopGame } from './logic';
import { redactGameForSlot } from './redact';
import type { GameRecord } from './types';
import { PLAYER_COLORS } from './constants';

function sampleGame(): GameRecord {
    const now = 1;
    const pending: GameRecord = {
        gameId: 'qd-test',
        status: 'PENDING',
        players: [
            { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0]!, isAI: false },
            { slotIndex: 1, name: '', color: PLAYER_COLORS[1]!, isAI: false }
        ],
        qDayState: createInitialState('qd-test', 9),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: 0
    };
    return activateCoopGame(pending, now);
}

describe('redactGameForSlot', () => {
    it('zeros other human research points for a viewer', () => {
        const game = sampleGame();
        game.qDayState.seats[0]!.researchPoints = 3;
        game.qDayState.seats[1]!.researchPoints = 2;
        const redacted = redactGameForSlot(game, 0);
        expect(redacted.qDayState.seats[0]!.researchPoints).toBe(3);
    });
});
