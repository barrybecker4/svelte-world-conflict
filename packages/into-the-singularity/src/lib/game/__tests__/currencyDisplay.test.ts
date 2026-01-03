import { describe, it, expect, beforeEach } from 'vitest';
import { CurrencyDisplay } from '../currencyDisplay';
import type { MacroState } from '../types';

describe('CurrencyDisplay', () => {
    let macro: MacroState;
    const btcPrice = 100_000; // $100k per BTC

    beforeEach(() => {
        macro = {
            currentDate: new Date('2024-01-01'),
            yearsElapsed: 0,
            monetaryStandard: 'fiat',
            interestRate: 0.05,
            inflationRate: 0.02,
            btcDeflationRate: 0,
            assetPrices: {
                stockIndex: 100,
                bondIndex: 100,
                gold: 2000,
                bitcoin: btcPrice,
                realEstate: 300_000
            },
            globalAIPopulation: 0,
            achievedMilestones: [],
            politicalState: {
                president: {
                    name: 'Test President',
                    party: 'independent',
                    termStart: new Date('2024-01-01'),
                    termEnd: new Date('2028-01-01')
                },
                policies: {
                    corporateTaxRate: 0.21,
                    capitalGainsTaxRate: 0.20,
                    aiRegulationLevel: 0.5,
                    monetaryPolicy: 'neutral'
                }
            },
            events: []
        };
    });

    describe('format', () => {
        it('should format USD in fiat mode', () => {
            const display = new CurrencyDisplay('fiat');
            expect(display.format(1000, btcPrice)).toBe('$1.00K');
            expect(display.format(1_000_000, btcPrice)).toBe('$1.00M');
            expect(display.format(100, btcPrice)).toBe('$100.00');
        });

        it('should format BTC in bitcoin mode', () => {
            const display = new CurrencyDisplay('bitcoin');
            const btcAmount = 1000 / btcPrice; // 0.01 BTC
            expect(display.format(1000, btcPrice)).toBe('₿0.010000');
            expect(display.format(100_000, btcPrice)).toBe('₿1.0000');
            expect(display.format(10, btcPrice)).toBe('₿0.00010000');
        });

        it('should use appropriate decimal places for BTC', () => {
            const display = new CurrencyDisplay('bitcoin');
            // >= 1 BTC: 4 decimals
            expect(display.format(btcPrice, btcPrice)).toBe('₿1.0000');
            // >= 0.01 BTC: 6 decimals
            expect(display.format(btcPrice * 0.01, btcPrice)).toBe('₿0.010000');
            // < 0.01 BTC: 8 decimals
            expect(display.format(btcPrice * 0.001, btcPrice)).toBe('₿0.00100000');
        });
    });

    describe('formatUSD', () => {
        it('should format with appropriate units', () => {
            const display = new CurrencyDisplay('fiat');
            expect(display.formatUSD(100)).toBe('$100.00');
            expect(display.formatUSD(1000)).toBe('$1.00K');
            expect(display.formatUSD(1_000_000)).toBe('$1.00M');
            expect(display.formatUSD(1_000_000_000)).toBe('$1.00B');
        });
    });

    describe('formatDual', () => {
        it('should show both currencies in fiat mode (USD first, then BTC)', () => {
            const display = new CurrencyDisplay('fiat');
            const result = display.formatDual(1000, btcPrice);
            // Format: "$1.00K (₿0.010000)"
            expect(result).toContain('$1.00K');
            expect(result).toContain('₿');
            expect(result.startsWith('$')).toBe(true);
        });

        it('should show both currencies in bitcoin mode (BTC first, then USD)', () => {
            const display = new CurrencyDisplay('bitcoin');
            const result = display.formatDual(1000, btcPrice);
            // Format: "₿0.010000 ($1.00K)"
            expect(result).toContain('₿');
            expect(result).toContain('$1.00K');
            expect(result.startsWith('₿')).toBe(true);
        });
    });

    describe('getBtcPrice', () => {
        it('should get BTC price from macro state', () => {
            const display = new CurrencyDisplay('bitcoin');
            expect(display.getBtcPrice(macro)).toBe(btcPrice);
        });

        it('should default to 100k if price is missing', () => {
            const display = new CurrencyDisplay('bitcoin');
            const macroWithoutBtc: MacroState = {
                ...macro,
                assetPrices: {
                    ...macro.assetPrices,
                    bitcoin: 0
                }
            };
            // Should still work, but let's test with undefined
            const macroUndefined: any = {
                ...macro,
                assetPrices: {
                    ...macro.assetPrices,
                    bitcoin: undefined
                }
            };
            expect(display.getBtcPrice(macroUndefined)).toBe(100_000);
        });
    });

    describe('mode switching', () => {
        it('should format differently when mode changes', () => {
            let display = new CurrencyDisplay('fiat');
            expect(display.format(1000, btcPrice)).toBe('$1.00K');

            display = new CurrencyDisplay('bitcoin');
            expect(display.format(1000, btcPrice)).toBe('₿0.010000');
        });
    });
});

