import { describe, expect, it } from 'vitest';
import { getMacroTooltip } from '../macroTooltipCopy';

describe('getMacroTooltip', () => {
    it('labels fiat global GDP as real', () => {
        expect(getMacroTooltip('globalGdp', 'fiat')).toMatch(/^Real —/);
    });

    it('labels bitcoin global GDP as nominal in BTC', () => {
        expect(getMacroTooltip('globalGdp', 'bitcoin')).toMatch(/^Nominal \(₿\) —/);
    });

    it('labels fiat GDP growth as real and mentions inflation separation', () => {
        const text = getMacroTooltip('gdpGrowthRate', 'fiat');
        expect(text).toMatch(/^Real —/);
        expect(text).toContain('inflation');
    });

    it('labels inflation as nominal under fiat and transitional', () => {
        expect(getMacroTooltip('inflation', 'fiat')).toMatch(/^Nominal —/);
        expect(getMacroTooltip('inflation', 'transitional')).toMatch(/^Nominal —/);
    });

    it('labels bitcoin inflation tooltip as nominal deflation', () => {
        expect(getMacroTooltip('inflation', 'bitcoin')).toMatch(/^Nominal —/);
        expect(getMacroTooltip('inflation', 'bitcoin')).toContain('deflation');
    });

    it('covers chart-only macro metrics with basis tags', () => {
        expect(getMacroTooltip('interestRate', 'fiat')).toMatch(/^Nominal —/);
        expect(getMacroTooltip('marketSentiment', 'fiat')).toMatch(/^Index —/);
        expect(getMacroTooltip('energyThroughput', 'fiat')).toMatch(/^Physical —/);
    });
});
