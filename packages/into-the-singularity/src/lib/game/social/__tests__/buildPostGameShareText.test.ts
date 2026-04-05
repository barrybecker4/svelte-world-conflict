import { describe, expect, it } from 'vitest';
import { buildPostGameShareText } from '../buildPostGameShareText';

describe('buildPostGameShareText', () => {
    it('includes game url, winner, spectate link, and macro bullets', () => {
        const text = buildPostGameShareText({
            gameId: 'its-test',
            gameUrl: 'https://example.com/game/its-test',
            winnerCompanyName: 'WinnerCo',
            endReason: 'singularity',
            completedAt: Date.UTC(2026, 0, 15),
            macroHistory: [
                {
                    date: '2025-01-01',
                    indicators: {
                        bitcoinAdoption: 10,
                        aiWorkforcePercentage: 0.05,
                        inflationRate: 2,
                        unemploymentRate: 5,
                        gdpGrowthRate: 0,
                        globalGdp: 1,
                        interestRate: 0,
                        debtToGdp: 0,
                        marketSentiment: 0,
                        fiatConfidence: 0,
                        btcDeflationRate: 0,
                        assetPrices: {
                            stockIndex: 1,
                            bondIndex: 1,
                            gold: 1,
                            bitcoin: 1,
                            realEstate: 1
                        },
                        companySharePrices: {}
                    }
                },
                {
                    date: '2026-01-01',
                    indicators: {
                        bitcoinAdoption: 50,
                        aiWorkforcePercentage: 0.4,
                        inflationRate: 3,
                        unemploymentRate: 6,
                        gdpGrowthRate: 0,
                        globalGdp: 1,
                        interestRate: 0,
                        debtToGdp: 0,
                        marketSentiment: 0,
                        fiatConfidence: 0,
                        btcDeflationRate: 0,
                        assetPrices: {
                            stockIndex: 1,
                            bondIndex: 1,
                            gold: 1,
                            bitcoin: 1,
                            realEstate: 1
                        },
                        companySharePrices: {}
                    }
                }
            ],
            currentDate: '2026-01-15',
            singularityReached: true
        });
        expect(text).toContain('https://example.com/game/its-test');
        expect(text).toContain('WinnerCo');
        expect(text).toContain('spectate=1');
        expect(text).toContain('Macro highlights');
    });
});
