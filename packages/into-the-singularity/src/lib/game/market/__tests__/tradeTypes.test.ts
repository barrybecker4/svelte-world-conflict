import { describe, it, expect } from 'vitest';
import { tradeFailureMessage, type InvestmentTradeFailureReason } from '../investments/tradeTypes';

const allReasons: InvestmentTradeFailureReason[] = [
    'invalid_quantity',
    'target_not_found',
    'target_inactive',
    'insufficient_shares',
    'invalid_asset',
    'invalid_amount',
    'bitcoin_standard_buy_blocked',
    'bitcoin_standard_sell_blocked',
    'bonds_bitcoin_standard_blocked',
    'asset_price_unavailable',
    'insufficient_cash',
    'insufficient_holdings',
    'quote_error'
];

describe('tradeFailureMessage', () => {
    it('returns non-empty text for every failure reason', () => {
        for (const reason of allReasons) {
            const msg = tradeFailureMessage(reason);
            expect(msg.length).toBeGreaterThan(0);
        }
    });

    it('includes asset in holdings message', () => {
        expect(tradeFailureMessage('insufficient_holdings', { tradableAsset: 'gold' })).toContain('gold');
    });

    it('includes asset in invalid price message when provided', () => {
        expect(tradeFailureMessage('asset_price_unavailable', { tradableAsset: 'bitcoin' })).toContain('bitcoin');
    });

    it('uses generic asset price copy when asset omitted', () => {
        expect(tradeFailureMessage('asset_price_unavailable')).toBe('Asset price not available');
    });
});
