import { describe, expect, it } from 'vitest';
import type { MacroHistoryEntry, MacroHistorySnapshot } from '#lib/game/types.js';
import { getHalfYearKey, trimMacroHistoryPreservingHalfYearlyAnchors } from '../macro/macroHistoryTrim';

function snap(): MacroHistorySnapshot {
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
        assetPrices: { stockIndex: 1, bondIndex: 1, gold: 1, bitcoin: 1, realEstate: 1 },
        companySharePrices: { a: 1 }
    };
}

function entry(d: string): MacroHistoryEntry {
    return { date: new Date(d), indicators: snap() };
}

describe('macroHistoryTrim', () => {
    describe('getHalfYearKey', () => {
        it('maps Jan–Jun to first half and Jul–Dec to second half', () => {
            expect(getHalfYearKey(new Date(2030, 0, 1))).toBe(2030 * 2 + 0);
            expect(getHalfYearKey(new Date(2030, 5, 30))).toBe(2030 * 2 + 0);
            expect(getHalfYearKey(new Date(2030, 6, 1))).toBe(2030 * 2 + 1);
            expect(getHalfYearKey(new Date(2030, 11, 31))).toBe(2030 * 2 + 1);
        });
    });

    describe('trimMacroHistoryPreservingHalfYearlyAnchors', () => {
        it('returns empty for empty input', () => {
            expect(trimMacroHistoryPreservingHalfYearlyAnchors([], new Date('2030-06-15'), 10)).toEqual([]);
        });

        it('never returns more than maxEntries', () => {
            const current = new Date('2030-06-15');
            const history: MacroHistoryEntry[] = [];
            for (let i = 0; i < 50; i++) {
                const d = new Date(current);
                d.setDate(d.getDate() - i);
                history.push({ date: d, indicators: snap() });
            }
            const maxEntries = 12;
            const trimmed = trimMacroHistoryPreservingHalfYearlyAnchors(history, current, maxEntries);
            expect(trimmed.length).toBeLessThanOrEqual(maxEntries);
        });

        it('sorts result by date ascending', () => {
            const current = new Date('2030-06-15');
            const history = [entry('2030-06-10'), entry('2025-01-01'), entry('2030-01-05')];
            const trimmed = trimMacroHistoryPreservingHalfYearlyAnchors(history, current, 100);
            for (let i = 1; i < trimmed.length; i++) {
                expect(trimmed[i].date.getTime()).toBeGreaterThanOrEqual(trimmed[i - 1].date.getTime());
            }
        });

        it('keeps at least one entry per half-year anchor when over cap', () => {
            const current = new Date('2030-06-15');
            const keysInWindow = new Set<number>();
            for (let k = getHalfYearKey(current) - 9; k <= getHalfYearKey(current); k++) {
                keysInWindow.add(k);
            }
            const history: MacroHistoryEntry[] = [];
            for (const key of keysInWindow) {
                const year = Math.floor(key / 2);
                const month = (key % 2) * 6;
                history.push(entry(`${year}-${String(month + 1).padStart(2, '0')}-15`));
            }
            for (let i = 0; i < 40; i++) {
                const d = new Date(current);
                d.setDate(d.getDate() - i);
                history.push({ date: d, indicators: snap() });
            }
            const trimmed = trimMacroHistoryPreservingHalfYearlyAnchors(history, current, 15);
            const trimmedKeys = new Set(trimmed.map(e => getHalfYearKey(e.date)));
            for (const key of keysInWindow) {
                expect(trimmedKeys.has(key)).toBe(true);
            }
        });
    });
});
