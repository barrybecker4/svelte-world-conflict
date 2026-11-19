import { describe, it, expect } from 'vitest';
import { addDays } from '#lib/game/utils/dateUtils.js';
import { buildBitcoinStandardConversionOrder } from '../bitcoinStandardConversion';
import { minimalCompany, minimalMacro, minimalAiDecisionContext } from '../../../__tests__/aiTestHelpers';

describe('buildBitcoinStandardConversionOrder', () => {
    const triggerDate = new Date('2035-07-01');

    it('returns null without transition clock starter on macro', () => {
        const macro = minimalMacro({
            occurredEventIds: [],
            pendingCascades: [{ eventId: 'bitcoin_standard', triggerDate }]
        });
        const company = minimalCompany({ id: 'c1', cash: 50_000 });
        const ctx = minimalAiDecisionContext({
            company,
            macro,
            currentDate: triggerDate,
            gameYear: 2035
        });
        expect(buildBitcoinStandardConversionOrder(ctx)).toBeNull();
    });

    it('returns a buy order after gradual strategic commitment when planned date and staggered week align', () => {
        const planned = new Date('2035-07-01');
        const approachDate = addDays(planned, -26 * 7);
        const macro = minimalMacro({
            occurredEventIds: ['btc_transition_strategic_commitment'],
            plannedBitcoinStandardDate: planned,
            pendingCascades: [],
            monetaryStandard: 'transitional'
        });
        const company = minimalCompany({
            id: 'c1',
            cash: 100_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const ctx = minimalAiDecisionContext({
            company,
            macro,
            currentDate: addDays(approachDate, 25 * 7 + 1),
            gameYear: 2035
        });
        const order = buildBitcoinStandardConversionOrder(ctx);
        expect(order).not.toBeNull();
        expect(order?.asset).toBe('bitcoin');
        expect(order?.side).toBe('buy');
    });

    it('returns null when conversion already completed', () => {
        const approachDate = addDays(triggerDate, -26 * 7);
        const macro = minimalMacro({
            occurredEventIds: ['bitcoin_standard_approaching'],
            monetaryStandard: 'fiat',
            pendingCascades: [{ eventId: 'bitcoin_standard', triggerDate }]
        });
        const company = minimalCompany({
            id: 'done-co',
            cash: 100_000,
            aiState: { bitcoinStandardConversionCompleted: true },
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const ctx = minimalAiDecisionContext({
            company,
            macro,
            currentDate: addDays(approachDate, 20 * 7),
            gameYear: 2035
        });
        expect(buildBitcoinStandardConversionOrder(ctx)).toBeNull();
    });

    it('returns null before staggered conversion week', () => {
        const approachDate = addDays(triggerDate, -26 * 7);
        const macro = minimalMacro({
            occurredEventIds: ['bitcoin_standard_approaching'],
            monetaryStandard: 'fiat',
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 },
            pendingCascades: [{ eventId: 'bitcoin_standard', triggerDate }]
        });
        const company = minimalCompany({
            id: 'early-co',
            cash: 100_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const ctx = minimalAiDecisionContext({
            company,
            macro,
            currentDate: addDays(approachDate, -7),
            gameYear: 2035
        });
        expect(buildBitcoinStandardConversionOrder(ctx)).toBeNull();
    });

    it('returns null when currentDate missing', () => {
        const macro = minimalMacro({
            occurredEventIds: ['bitcoin_standard_approaching'],
            monetaryStandard: 'fiat',
            pendingCascades: [{ eventId: 'bitcoin_standard', triggerDate }]
        });
        const company = minimalCompany({
            id: 'c1',
            cash: 100_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const ctx = minimalAiDecisionContext({
            company,
            macro,
            gameYear: 2035
        });
        expect(ctx.currentDate).toBeUndefined();
        expect(buildBitcoinStandardConversionOrder(ctx)).toBeNull();
    });
});
