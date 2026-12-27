import { describe, expect, it } from 'vitest';
import type { TradeOffer } from '#lib/game/entities/gameTypes.js';
import { resolvePendingTradeForPlayer } from './resolvePendingTrade.js';

function trade(overrides: Partial<TradeOffer> & Pick<TradeOffer, 'id'>): TradeOffer {
    return {
        initiatorSlot: 0,
        recipientSlot: 1,
        initiatorProperties: [],
        recipientProperties: [3],
        initiatorMoney: 235,
        recipientMoney: 0,
        status: 'pending',
        createdAt: 1,
        lastUpdated: 1,
        ...overrides
    };
}

describe('resolvePendingTradeForPlayer', () => {
    it('returns the trade when id matches', () => {
        const pending = [trade({ id: 'trade-server' })];
        expect(resolvePendingTradeForPlayer(pending, 'trade-server', 1)).toEqual({
            kind: 'found',
            trade: pending[0]
        });
    });

    it('falls back to the sole pending trade involving the player when id misses (issue #558)', () => {
        const pending = [trade({ id: 'trade-server' })];
        expect(resolvePendingTradeForPlayer(pending, 'trade-client-local', 1)).toEqual({
            kind: 'found',
            trade: pending[0]
        });
        expect(resolvePendingTradeForPlayer(pending, 'trade-client-local', 0)).toEqual({
            kind: 'found',
            trade: pending[0]
        });
    });

    it('returns gone when id misses and the player has no pending trades (idempotent already-gone)', () => {
        const pending = [trade({ id: 'trade-other', initiatorSlot: 2, recipientSlot: 3 })];
        expect(resolvePendingTradeForPlayer(pending, 'missing', 1)).toEqual({ kind: 'gone' });
        expect(resolvePendingTradeForPlayer([], 'missing', 1)).toEqual({ kind: 'gone' });
    });

    it('returns missing when id misses and multiple participant trades exist', () => {
        const pending = [
            trade({ id: 'trade-a', initiatorSlot: 0, recipientSlot: 1 }),
            trade({ id: 'trade-b', initiatorSlot: 2, recipientSlot: 1 })
        ];
        expect(resolvePendingTradeForPlayer(pending, 'missing', 1)).toEqual({ kind: 'missing' });
    });

    it('coerces string slot values when matching participants', () => {
        const pending = [trade({ id: 'trade-server', recipientSlot: '1' as unknown as number })];
        expect(resolvePendingTradeForPlayer(pending, 'trade-client-local', 1)).toEqual({
            kind: 'found',
            trade: pending[0]
        });
    });
});
