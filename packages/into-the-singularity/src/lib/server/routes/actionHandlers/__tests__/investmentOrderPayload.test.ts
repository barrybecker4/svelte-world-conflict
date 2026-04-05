import { describe, it, expect } from 'vitest';
import { parseInvestmentOrderItem, parseInvestmentOrdersArray } from '../investmentOrderPayload';

describe('parseInvestmentOrderItem', () => {
    const valid = {
        type: 'market' as const,
        side: 'buy' as const,
        amount: 100,
        asset: 'gold' as const
    };

    it('parses action context', () => {
        const r = parseInvestmentOrderItem(valid, { kind: 'action' });
        expect(typeof r).not.toBe('string');
        if (typeof r !== 'string') {
            expect(r.amount).toBe(100);
            expect(r.type).toBe('market');
        }
    });

    it('uses budget-style labels with index', () => {
        expect(parseInvestmentOrderItem(null, { kind: 'budget', index: 2 })).toBe(
            'Invalid budget: investmentOrders[2]'
        );
        expect(parseInvestmentOrderItem({ ...valid, type: 'x' }, { kind: 'budget', index: 0 })).toBe(
            'Invalid budget: investmentOrders[0].type'
        );
    });
});

describe('parseInvestmentOrdersArray', () => {
    it('returns empty array for null', () => {
        expect(parseInvestmentOrdersArray(null)).toEqual([]);
    });

    it('rejects non-array', () => {
        expect(parseInvestmentOrdersArray({})).toBe('Invalid budget: investmentOrders must be an array');
    });
});
