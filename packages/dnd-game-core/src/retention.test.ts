import { describe, it, expect } from 'vitest';
import { isGameExpired, retentionExpiresAt, retentionReason } from './retention';
import { ABANDONED_RETENTION_MS, PAUSED_RETENTION_MS } from './constants';
import { createUnifiedPartyLayout } from './party/partyLayout';
import type { GameRecord } from './types';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function game(overrides: Partial<GameRecord> & Pick<GameRecord, 'status'>): GameRecord {
    const now = Date.now();
    return {
        gameId: 'dnd-test',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Hero', color: '#000' }],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            party: createUnifiedPartyLayout([0])
        },
        createdAt: now - 30 * DAY,
        lastUpdateAt: now - 30 * DAY,
        ...overrides
    };
}

describe('retention', () => {
    it('COMPLETED is expired immediately', () => {
        const g = game({ status: 'COMPLETED' });
        expect(isGameExpired(g)).toBe(true);
        expect(retentionReason(g)).toBe('completed');
    });

    it('PAUSED kept under 14 days since last activity', () => {
        const now = Date.now();
        const g = game({
            status: 'PAUSED',
            createdAt: now - 13 * DAY,
            lastUpdateAt: now - 13 * DAY
        });
        expect(isGameExpired(g, now)).toBe(false);
        expect(retentionExpiresAt(g)).toBe((g.lastUpdateAt ?? g.createdAt) + PAUSED_RETENTION_MS);
    });

    it('PAUSED expired after 14 days since last activity', () => {
        const now = Date.now();
        const g = game({
            status: 'PAUSED',
            createdAt: now - 15 * DAY,
            lastUpdateAt: now - 15 * DAY
        });
        expect(isGameExpired(g, now)).toBe(true);
        expect(retentionReason(g)).toBe('paused_expired');
    });

    it('ACTIVE kept under 24h since last activity', () => {
        const now = Date.now();
        const g = game({
            status: 'ACTIVE',
            createdAt: now - 2 * DAY,
            lastUpdateAt: now - 23 * HOUR
        });
        expect(isGameExpired(g, now)).toBe(false);
    });

    it('ACTIVE expired after 24h since last activity', () => {
        const now = Date.now();
        const g = game({
            status: 'ACTIVE',
            createdAt: now - 2 * DAY,
            lastUpdateAt: now - 25 * HOUR
        });
        expect(isGameExpired(g, now)).toBe(true);
        expect(retentionReason(g)).toBe('active_expired');
    });

    it('PENDING expired by createdAt after 24h', () => {
        const now = Date.now();
        const g = game({
            status: 'PENDING',
            createdAt: now - 25 * HOUR,
            lastUpdateAt: now
        });
        expect(isGameExpired(g, now)).toBe(true);
        expect(retentionExpiresAt(g)).toBe(g.createdAt + ABANDONED_RETENTION_MS);
    });

    it('PENDING kept under 24h from createdAt', () => {
        const now = Date.now();
        const g = game({
            status: 'PENDING',
            createdAt: now - 23 * HOUR,
            lastUpdateAt: now
        });
        expect(isGameExpired(g, now)).toBe(false);
    });
});
