import { describe, expect, it } from 'vitest';
import { buildMacroWhatIfOneLiner } from '../buildMacroWhatIfOneLiner';
import type { MacroHistorySnapshot } from '$lib/game/types';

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

describe('buildMacroWhatIfOneLiner', () => {
    it('returns a sparse-data line when no history and no milestones', () => {
        const line = buildMacroWhatIfOneLiner({
            macroHistory: [],
            currentDate: '2025-01-01',
            variantSalt: 'sparse-test-salt'
        });
        expect(line.length).toBeGreaterThan(20);
        expect(
            /Too little macro history|tape is too thin|Not enough macro samples/i.test(line)
        ).toBe(true);
    });

    it('prefers event-log line when it matches before macro/milestone fallbacks', () => {
        const line = buildMacroWhatIfOneLiner({
            macroHistory: [],
            currentDate: '2025-01-01',
            achievedMilestones: ['ignored_when_event_matches'],
            eventLog: [
                {
                    id: 'e1',
                    type: 'black_swan',
                    timestamp: new Date('2024-01-01'),
                    title: 'Nuclear',
                    description: '',
                    data: { eventId: 'nuclear_war_extinction' }
                }
            ],
            variantSalt: 'evt'
        });
        expect(
            /nuclear|deterrence|escalation/i.test(line)
        ).toBe(true);
    });

    it('uses milestone fallback when history has fewer than two points and events do not match', () => {
        const unknownId = 'unknown_milestone_for_whatif_test';
        const line = buildMacroWhatIfOneLiner({
            macroHistory: [{ date: '2020-01-01', indicators: snap({ inflationRate: 5 }) }],
            currentDate: '2025-01-01',
            achievedMilestones: [unknownId],
            eventLog: [
                {
                    id: 'e0',
                    type: 'tech_unlock',
                    timestamp: new Date('2020-01-01'),
                    title: 'T',
                    description: '',
                    data: { milestone: 'x' }
                }
            ],
            variantSalt: 'ms'
        });
        expect(line).toContain(unknownId);
        expect(
            /already in play|changed what|Once .+ landed/i.test(line)
        ).toBe(true);
    });

    it('picks AI line when AI swing dominates normalized deltas', () => {
        const line = buildMacroWhatIfOneLiner({
            macroHistory: [
                { date: '2020-01-01', indicators: snap({ aiWorkforcePercentage: 0.01, bitcoinAdoption: 1 }) },
                {
                    date: '2025-01-01',
                    indicators: snap({ aiWorkforcePercentage: 0.81, bitcoinAdoption: 5 })
                }
            ],
            currentDate: '2025-01-01'
        });
        expect(/AI workforce|automation diffusion|humans retained/i.test(line)).toBe(true);
    });

    it('picks Bitcoin line when adoption swing dominates', () => {
        const line = buildMacroWhatIfOneLiner({
            macroHistory: [
                { date: '2020-01-01', indicators: snap({ aiWorkforcePercentage: 0.1, bitcoinAdoption: 2 }) },
                {
                    date: '2025-01-01',
                    indicators: snap({ aiWorkforcePercentage: 0.11, bitcoinAdoption: 92 })
                }
            ],
            currentDate: '2025-01-01'
        });
        expect(/bitcoin|adoption|hard-money|numeraire/i.test(line.toLowerCase())).toBe(true);
    });

    it('uses milestone fallback when two-point history lacks comparable endpoints', () => {
        const unknownId = 'another_unknown_milestone_whatif';
        const line = buildMacroWhatIfOneLiner({
            macroHistory: [
                { date: '2020-01-01', indicators: {} },
                { date: '2025-01-01', indicators: {} }
            ],
            currentDate: '2025-01-01',
            achievedMilestones: [unknownId]
        });
        expect(line).toContain(unknownId);
    });
});
