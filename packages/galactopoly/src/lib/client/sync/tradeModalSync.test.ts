import { describe, expect, it, vi } from 'vitest';
import type { TradeOffer } from '#lib/game/entities/gameTypes.js';
import type { GalactopolyWireAction } from '#lib/game/actions/types.js';
import { findIncomingTrade, syncTradeModalFromAction, syncTradeModalFromState } from './tradeModalSync';

const sampleTrade: TradeOffer = {
    id: 'trade-1',
    initiatorSlot: 0,
    recipientSlot: 1,
    initiatorProperties: [1],
    recipientProperties: [2],
    initiatorMoney: 0,
    recipientMoney: 100,
    status: 'pending',
    createdAt: 1,
    lastUpdated: 1
};

describe('tradeModalSync', () => {
    it('opens modal for recipient from presentation on duplicate path', () => {
        const openIncomingTrade = vi.fn();
        const closeTradeModal = vi.fn();
        const action: GalactopolyWireAction = {
            type: 'tradeOffer',
            playerSlot: 0,
            recipientSlot: 1,
            initiatorProperties: [1],
            recipientProperties: [2],
            initiatorMoney: 0,
            recipientMoney: 100,
            presentation: {
                playerEvents: [],
                tradeOffer: sampleTrade
            }
        };

        syncTradeModalFromAction(null, action, 1, { openIncomingTrade, closeTradeModal });

        expect(openIncomingTrade).toHaveBeenCalledWith(sampleTrade);
        expect(closeTradeModal).not.toHaveBeenCalled();
    });

    it('opens modal for recipient from pendingTrades when presentation is missing', () => {
        const openIncomingTrade = vi.fn();
        const action: GalactopolyWireAction = {
            type: 'tradeOffer',
            playerSlot: 0,
            recipientSlot: 1,
            initiatorProperties: [1],
            recipientProperties: [2],
            initiatorMoney: 0,
            recipientMoney: 100
        };

        syncTradeModalFromAction({ pendingTrades: [sampleTrade] } as any, action, 1, {
            openIncomingTrade,
            closeTradeModal: vi.fn()
        });

        expect(openIncomingTrade).toHaveBeenCalledWith(sampleTrade);
    });

    it('does not open modal for the initiator', () => {
        const openIncomingTrade = vi.fn();
        const action: GalactopolyWireAction = {
            type: 'tradeOffer',
            playerSlot: 0,
            recipientSlot: 1,
            initiatorProperties: [1],
            recipientProperties: [2],
            initiatorMoney: 0,
            recipientMoney: 100,
            presentation: { tradeOffer: sampleTrade }
        };

        syncTradeModalFromAction(null, action, 0, { openIncomingTrade, closeTradeModal: vi.fn() });

        expect(openIncomingTrade).not.toHaveBeenCalled();
    });

    it('findIncomingTrade coerces slot types', () => {
        const trade = findIncomingTrade(
            { pendingTrades: [{ ...sampleTrade, recipientSlot: '1' as unknown as number }] } as any,
            1
        );
        expect(trade?.id).toBe('trade-1');
    });

    it('syncTradeModalFromState opens pending incoming trade after resync', () => {
        const openIncomingTrade = vi.fn();
        syncTradeModalFromState({ pendingTrades: [sampleTrade] } as any, 1, { openIncomingTrade });
        expect(openIncomingTrade).toHaveBeenCalledWith(sampleTrade);
    });
});
