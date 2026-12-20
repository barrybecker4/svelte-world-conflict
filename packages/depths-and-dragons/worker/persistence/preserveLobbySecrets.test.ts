import { describe, expect, it } from 'vitest';
import type { GameRecord } from '@dnd/game-core/types';
import { preserveLobbySecrets } from './preserveLobbySecrets';

function lobby(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'dnd-secrets',
        status: 'PENDING',
        hostSlotIndex: 0,
        maxPlayers: 3,
        players: [
            { slotIndex: 0, name: 'Host', color: '#f00' },
            { slotIndex: 1, name: 'Guest', color: '#0f0' },
            { slotIndex: 2, name: '', color: '#00f' }
        ],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: 1,
        lastUpdateAt: 2,
        ...overrides
    };
}

describe('preserveLobbySecrets', () => {
    it('restores seat claims omitted from a redacted lobby snapshot', () => {
        const existing = lobby({ slotClaims: { '0': 'host-claim', '1': 'guest-claim' } });
        const incoming = lobby();
        expect(preserveLobbySecrets(incoming, existing).slotClaims).toEqual({
            '0': 'host-claim',
            '1': 'guest-claim'
        });
    });

    it('drops claims for seats that are no longer occupied', () => {
        const existing = lobby({ slotClaims: { '0': 'host-claim', '1': 'guest-claim' } });
        const incoming = lobby({
            players: [
                { slotIndex: 0, name: 'Host', color: '#f00' },
                { slotIndex: 1, name: '', color: '#0f0' },
                { slotIndex: 2, name: '', color: '#00f' }
            ]
        });
        expect(preserveLobbySecrets(incoming, existing).slotClaims).toEqual({ '0': 'host-claim' });
    });
});
