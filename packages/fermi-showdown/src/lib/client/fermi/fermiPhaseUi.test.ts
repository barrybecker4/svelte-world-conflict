import { describe, expect, it } from 'vitest';
import {
    answeringDraftKey,
    getFermiWinners,
    getFermiSlotInfo,
    phaseMetaTimerLabel,
    showStandaloneFooterQuit
} from './fermiPhaseUi';
import type { GameRecord } from '#lib/game/types.js';

function game(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        maxPlayers: 4,
        hostSlotIndex: 0,
        players: [
            { slotIndex: 0, name: 'Ada', color: '#f00' },
            { slotIndex: 1, name: 'Bob', color: '#0f0' }
        ],
        fermi: {
            phase: 'ANSWERING',
            roundIndex: 0,
            totalRounds: 5,
            phaseEndsAt: Date.now() + 30_000,
            scores: { '0': 2, '1': 2 },
            submissions: {},
            currentQuestion: {
                id: 'q1',
                prompt: 'How many?',
                axisMin: 1,
                axisMax: 100,
                unit: 'items'
            }
        },
        ...overrides
    } as GameRecord;
}

describe('fermiPhaseUi', () => {
    it('finds tied winners', () => {
        const winners = getFermiWinners(game());
        expect(winners).toHaveLength(2);
    });

    it('builds answering draft key', () => {
        expect(answeringDraftKey(game())).toBe('0:q1');
    });

    it('describes open slot info', () => {
        const g = game({
            players: [{ slotIndex: 0, name: 'Ada', color: '#f00' }]
        });
        expect(getFermiSlotInfo(g, 1, 0).type).toBe('open');
    });

    it('shows countdown label when armed', () => {
        const g = game({
            fermi: {
                ...game().fermi,
                phase: 'BETWEEN_ROUNDS',
                phaseEndsAt: Date.now() + 10_000
            }
        });
        const label = phaseMetaTimerLabel(g, 1);
        expect(label).toMatch(/s$/);
    });

    it('hides standalone footer quit during answering', () => {
        expect(showStandaloneFooterQuit(game(), 'playing', 0, true)).toBe(false);
    });
});
