import { describe, expect, it } from 'vitest';
import { buildMacroRecapHighlights, MACRO_RECAP_MAX_LINES } from '../buildMacroRecapHighlights';
import type { MacroHistorySnapshot } from '#lib/game/types.js';

function snap(partial: Partial<MacroHistorySnapshot>): MacroHistorySnapshot {
    return {
        gdpGrowthRate: 0,
        globalGdp: 1,
        inflationRate: 0,
        unemploymentRate: 0,
        interestRate: 0,
        debtToGdp: 0,
        marketSentiment: 0,
        bitcoinAdoption: 0,
        fiatConfidence: 0,
        btcDeflationRate: 0,
        aiWorkforcePercentage: 0,
        assetPrices: {
            stockIndex: 1,
            bondIndex: 1,
            gold: 1,
            bitcoin: 1,
            realEstate: 1
        },
        companySharePrices: {},
        ...partial
    };
}

describe('buildMacroRecapHighlights', () => {
    it('returns empty array when no history and no milestones or outcome', () => {
        expect(
            buildMacroRecapHighlights({
                macroHistory: [],
                currentDate: '2025-01-01'
            })
        ).toEqual([]);
    });

    it('adds fallback line when only milestones, no history', () => {
        const lines = buildMacroRecapHighlights({
            macroHistory: [],
            currentDate: '2025-06-01',
            achievedMilestones: ['agi_reached']
        });
        expect(lines.some(l => l.includes('No macro history'))).toBe(true);
        expect(lines.some(l => l.includes('milestones'))).toBe(true);
    });

    it('describes span and endpoints for two-point monotonic series', () => {
        const lines = buildMacroRecapHighlights({
            macroHistory: [
                {
                    date: '2020-01-01',
                    indicators: snap({ bitcoinAdoption: 5, aiWorkforcePercentage: 0.02, inflationRate: 2 })
                },
                {
                    date: '2024-12-31',
                    indicators: snap({ bitcoinAdoption: 40, aiWorkforcePercentage: 0.35, inflationRate: 4 })
                }
            ],
            currentDate: '2024-12-31',
            endReason: 'singularity',
            winnerName: 'Acme Corp'
        });
        expect(lines[0]).toContain('Macro snapshots span');
        expect(lines.some(l => l.includes('Bitcoin adoption'))).toBe(true);
        expect(lines.some(l => l.includes('AI workforce'))).toBe(true);
        expect(lines.some(l => l.includes('Peak inflation'))).toBe(true);
        expect(lines.some(l => l.includes('Peak unemployment'))).toBe(true);
        expect(lines.some(l => l.includes('singularity'))).toBe(true);
        expect(lines.some(l => l.includes('Acme Corp'))).toBe(true);
    });

    it('caps line count', () => {
        const many: { date: string; indicators: MacroHistorySnapshot }[] = [];
        for (let i = 0; i < 20; i++) {
            many.push({
                date: `2020-0${1 + (i % 9)}-01`,
                indicators: snap({
                    inflationRate: i * 0.5,
                    unemploymentRate: i * 0.1,
                    bitcoinAdoption: i,
                    aiWorkforcePercentage: i * 0.01
                })
            });
        }
        const lines = buildMacroRecapHighlights({
            macroHistory: many,
            currentDate: '2025-01-01',
            achievedMilestones: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'],
            endReason: 'end_year'
        });
        expect(lines.length).toBeLessThanOrEqual(MACRO_RECAP_MAX_LINES);
    });

    it('prefers extinction copy when extinctionReached', () => {
        const lines = buildMacroRecapHighlights({
            macroHistory: [],
            currentDate: '2025-01-01',
            extinctionReached: true
        });
        expect(lines.some(l => l.includes('extinction') || l.includes('collapse'))).toBe(true);
    });

    it('appends world fate lines from occurred dystopian events and CBDC regime', () => {
        const lines = buildMacroRecapHighlights({
            macroHistory: [],
            currentDate: '2042-01-01',
            endReason: 'singularity',
            occurredEventIds: ['global_cbdc_launch', 'genocide_unwanted_demographics', 'china_leads_asi_race'],
            monetaryStandard: 'fiat',
            variantSalt: 'test-salt'
        });
        expect(lines.some(l => /genocide|extermination/i.test(l))).toBe(true);
        expect(lines.some(l => /ASI|rival bloc|relocated/i.test(l))).toBe(true);
        expect(lines.some(l => /No Bitcoin standard|sovereign ledgers|never cleared/i.test(l))).toBe(true);
    });
});
