import { describe, expect, it } from 'vitest';
import { SOUNDS } from '#lib/client/audio/sounds.js';
import type { GameRecord } from './types.js';
import {
    buildGameSummaryRows,
    formatGameOverHeadline,
    formatGameOverReason,
    gameOverFanfare,
    gameOverOutcome
} from './gameSummary.js';

function game(partial: {
    winnerSlot?: number | null;
    endedByLeave?: boolean;
    hands?: GameRecord['ethicsState']['hands'];
    turnLog?: GameRecord['ethicsState']['turnLog'];
}): GameRecord {
    return {
        gameId: 'g1',
        hostSlotIndex: 0,
        status: 'COMPLETED',
        maxPlayers: 3,
        createdAt: 1,
        lastMoveAt: 1,
        lastUpdateAt: 1,
        players: [
            { slotIndex: 0, name: 'Alice', color: '#f00' },
            { slotIndex: 1, name: 'Bob', color: '#0f0' },
            { slotIndex: 2, name: '', color: '#00f' }
        ],
        ethicsState: {
            phase: 'GAME_OVER',
            phaseStartedAt: 1,
            phaseEndsAt: 0,
            turnIndex: 4,
            askingSlot: 0,
            hands: partial.hands ?? { '0': [], '1': ['d2', 'd3'], '2': [] },
            replies: {},
            dilemmaDeck: [],
            dilemmaDiscard: [],
            replyDeck: [],
            replyDiscard: [],
            active: null,
            turnLog: partial.turnLog ?? [
                {
                    turnIndex: 0,
                    askingSlot: 0,
                    answeringSlot: 1,
                    dilemmaId: 'd1',
                    prompt: 'Q',
                    answer: 'YES',
                    replyWas: 'YES',
                    matched: true
                },
                {
                    turnIndex: 1,
                    askingSlot: 1,
                    answeringSlot: 0,
                    dilemmaId: 'd2',
                    prompt: 'Q2',
                    answer: 'NO',
                    replyWas: 'YES',
                    matched: false
                }
            ],
            winnerSlot: partial.winnerSlot === undefined ? 0 : partial.winnerSlot,
            ratingFilter: ['everyone'],
            tagFilter: [],
            timersEnabled: false,
            timeLimitMs: 60_000,
            oneCardAnnounced: [],
            judgeMode: false,
            judgeVerdict: null,
            judgeReason: null,
            endedByLeave: partial.endedByLeave
        }
    };
}

describe('gameSummary', () => {
    it('sorts the winner first and counts remaining cards and matches', () => {
        const rows = buildGameSummaryRows(
            game({
                hands: { '0': [], '1': { count: 2 } as unknown as string[], '2': [] }
            })
        );
        expect(rows).toEqual([
            {
                slotIndex: 0,
                name: 'Alice',
                color: '#f00',
                cardsLeft: 0,
                matches: 1,
                isWinner: true
            },
            {
                slotIndex: 1,
                name: 'Bob',
                color: '#0f0',
                cardsLeft: 2,
                matches: 0,
                isWinner: false
            }
        ]);
    });

    it('personalizes the headline, reason, and fanfare', () => {
        const finished = game({});
        expect(gameOverOutcome(finished, 0)).toBe('victory');
        expect(gameOverOutcome(finished, 1)).toBe('defeat');
        expect(formatGameOverHeadline(finished, 0)).toBe('You win!');
        expect(formatGameOverHeadline(finished, 1)).toBe('Alice wins!');
        expect(formatGameOverReason(finished, 0)).toBe('You emptied your hand after a matching Reply.');
        expect(formatGameOverReason(finished, 1)).toBe('Alice emptied their hand after a matching Reply.');
        expect(gameOverFanfare(finished, 0)).toBe(SOUNDS.GAME_WON);
        expect(gameOverFanfare(finished, 1)).toBe(SOUNDS.GAME_LOST);
    });

    it('treats a leave-ended match as no winner and plays no fanfare', () => {
        const ended = game({ winnerSlot: null, endedByLeave: true });
        expect(gameOverOutcome(ended, 1)).toBe('ended');
        expect(formatGameOverHeadline(ended, 1)).toBe('Match ended');
        expect(formatGameOverReason(ended, 1)).toBe('A player left and too few people remained to continue.');
        expect(gameOverFanfare(ended, 1)).toBeNull();
    });
});
