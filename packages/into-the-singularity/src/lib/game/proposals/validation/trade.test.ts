import { describe, it, expect } from 'vitest';
import { validateTrade } from './trade';
import { minimalCompany, minimalMacro } from '../../ai/__tests__/aiTestHelpers';

describe('validateTrade', () => {
    it('rejects asset trade items', () => {
        const from = minimalCompany({ id: 'from', cash: 1e9 });
        const to = minimalCompany({ id: 'to', cash: 1e9 });
        expect(
            validateTrade({ offering: [{ type: 'asset', amount: 1, assetName: 'x' }] }, from, to, minimalMacro())
        ).toBe('Asset trades are not supported');
    });

    it('rejects shares with positive amount and no playerId', () => {
        const from = minimalCompany({
            id: 'from',
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map([['p1', 1000]])
            }
        });
        const to = minimalCompany({ id: 'to', cash: 1e9 });
        expect(validateTrade({ offering: [{ type: 'shares', amount: 10 }] }, from, to, minimalMacro())).toBe(
            'Share transfer requires playerId'
        );
    });

    it('validates requesting side cash (recipient must be able to pay)', () => {
        const from = minimalCompany({ id: 'from', cash: 1e9 });
        const to = minimalCompany({ id: 'to', cash: 100 });
        expect(validateTrade({ requesting: [{ type: 'cash', amount: 500 }] }, from, to, minimalMacro())).toBe(
            'Company does not have enough cash'
        );
    });

    it('validates requesting side bitcoin on fiat standard', () => {
        const from = minimalCompany({ id: 'from', cash: 1e9 });
        const to = minimalCompany({
            id: 'to',
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 50,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        expect(validateTrade({ requesting: [{ type: 'bitcoin', amount: 80 }] }, from, to, minimalMacro())).toBe(
            'Company does not have enough bitcoin'
        );
    });

    it('validates bitcoin standard: offering uses company cash as bitcoin balance', () => {
        const from = minimalCompany({ id: 'from', cash: 10 });
        const to = minimalCompany({ id: 'to', cash: 1e9 });
        expect(
            validateTrade(
                { offering: [{ type: 'bitcoin', amount: 50 }] },
                from,
                to,
                minimalMacro({ monetaryStandard: 'bitcoin' })
            )
        ).toBe('Company does not have enough bitcoin');
    });

    it('returns null for valid symmetric cash trade', () => {
        const from = minimalCompany({ id: 'from', cash: 10_000 });
        const to = minimalCompany({ id: 'to', cash: 5_000 });
        expect(
            validateTrade(
                {
                    offering: [{ type: 'cash', amount: 1_000 }],
                    requesting: [{ type: 'cash', amount: 500 }]
                },
                from,
                to,
                minimalMacro()
            )
        ).toBeNull();
    });
});
