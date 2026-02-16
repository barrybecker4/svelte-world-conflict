import { describe, it, expect, beforeEach } from 'vitest';
import { CurrencyDisplay, formatBitcoinAmount } from '../currencyDisplay';
import type { MacroState } from '../types';

describe('CurrencyDisplay', () => {
    let macro: MacroState;
    const btcPrice = 100_000; // $100k per BTC

    beforeEach(() => {
        macro = {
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
            globalAIPopulation: {
                total: 0,
                byTier: {
                    assistant: 0,
                    worker: 0,
                    manager: 0,
                    executive: 0
                }
            },
            achievedMilestones: []
        } as unknown as MacroState;
    });

    describe('format', () => {
        it('should format USD in fiat mode', () => {
            const display = new CurrencyDisplay('fiat');
            expect(display.format(1000, btcPrice)).toBe('$1.00K');
            expect(display.format(1_000_000, btcPrice)).toBe('$1.00M');
            expect(display.format(100, btcPrice)).toBe('$100.00');
        });

        it('should format BTC in bitcoin mode (max 5 significant digits)', () => {
            const display = new CurrencyDisplay('bitcoin');
            expect(display.format(1000, btcPrice)).toBe('₿0.01');
            expect(display.format(100_000, btcPrice)).toBe('₿1');
            expect(display.format(10, btcPrice)).toBe('₿0.0001');
        });

        it('should use at most 5 significant digits for BTC', () => {
            const display = new CurrencyDisplay('bitcoin');
            expect(display.format(btcPrice, btcPrice)).toBe('₿1');
            expect(display.format(btcPrice * 0.01, btcPrice)).toBe('₿0.01');
            expect(display.format(btcPrice * 0.001, btcPrice)).toBe('₿0.001');
        });

        it('should show comma delimiters for large BTC amounts', () => {
            const display = new CurrencyDisplay('bitcoin');
            expect(display.format(100_000 * 1234, btcPrice)).toBe('₿1,234');
            expect(display.format(100_000 * 1234567, btcPrice)).toBe('₿1,234,600');
        });

        it('should never use exponential notation for BTC (max 21M, no very large numbers)', () => {
            expect(formatBitcoinAmount(0.00001)).not.toMatch(/e/i);
            expect(formatBitcoinAmount(0.000001)).not.toMatch(/e/i);
            expect(formatBitcoinAmount(1e-7)).not.toMatch(/e/i);
            expect(formatBitcoinAmount(21_000_000)).not.toMatch(/e/i);
            expect(formatBitcoinAmount(0.00001)).toBe('₿0.00001');
        });
    });

    describe('formatUSD', () => {
        it('should format with appropriate units', () => {
            const display = new CurrencyDisplay('fiat');
            expect(display.formatUSD(100)).toBe('$100.00');
            expect(display.formatUSD(1000)).toBe('$1.00K');
            expect(display.formatUSD(1_000_000)).toBe('$1.00M');
            expect(display.formatUSD(1_000_000_000)).toBe('$1.00B');
            expect(display.formatUSD(1e12)).toBe('$1.00T');
            expect(display.formatUSD(1e15)).toBe('$1.00Q');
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
            expect(display.format(1000, btcPrice)).toBe('₿0.01');
        });
    });
});

