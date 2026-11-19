import { describe, it, expect, beforeEach } from 'vitest';
import { SATOSHI_SUB_UNIT_TIERS } from 'shared-ui/utils/satoshiUnitTooltip';
import {
    btcAmountExceedsDisplayCap,
    CurrencyDisplay,
    formatBitcoinAmount,
    formatChartBitcoin,
    formatBitcoinAmountOrThrow,
    getDisplayCapSupply,
    getBtcDisplayPrice,
    toNumeraireForDisplay,
    toNumeraireForDisplayCost
} from '../currencyDisplay';
import type { MacroState } from '#lib/game/types.js';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '#lib/game/constants/gameConstants.js';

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

        it('should format negative USD like positive (K/M/B and commas)', () => {
            const display = new CurrencyDisplay('fiat');
            expect(display.format(-81243.5, btcPrice)).toBe('-$81.24K');
            expect(display.format(-1322300000, btcPrice)).toBe('-$1.32B');
        });

        it('should format BTC in bitcoin mode (max 5 significant digits)', () => {
            const display = new CurrencyDisplay('bitcoin');
            expect(display.format(1000, btcPrice)).toBe('₿0.01');
            expect(display.format(100_000, btcPrice)).toBe('₿1');
            expect(display.format(10, btcPrice)).toBe('10,000 sat'); // 0.0001 BTC < 0.001, shown in sats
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
            expect(display.format(100_000 * 1234567, btcPrice)).toBe('₿1.23M');
        });

        it('should never use exponential notation for BTC (max 21M, no very large numbers)', () => {
            expect(formatBitcoinAmount(0.01)).not.toMatch(/e/i);
            expect(formatBitcoinAmount(21_000_000)).not.toMatch(/e/i);
            expect(formatBitcoinAmount(0.01)).toBe('₿0.01');
        });

        it('uses compact scale for very large BTC amounts instead of scientific notation', () => {
            expect(formatBitcoinAmount(2.513e28)).not.toMatch(/e/i);
            expect(formatBitcoinAmount(40_826_000)).toBe('₿40.83M');
        });

        it('should display satoshis for amounts less than 0.001 BTC', () => {
            expect(formatBitcoinAmount(0.00001)).toBe('1,000 sat'); // 0.00001 BTC = 1000 sats
            expect(formatBitcoinAmount(0.000001)).toBe('100 sat');
            expect(formatBitcoinAmount(0.0001)).toBe('10,000 sat');
            expect(formatBitcoinAmount(0.000999)).toBe('99,900 sat');
        });

        it('should use significant digits for sats under 100 (avoid rounding to 0)', () => {
            expect(formatBitcoinAmount(0.00000002134)).toContain('2.134');
            expect(formatBitcoinAmount(0.00000002134)).toContain(' sat');
            expect(formatBitcoinAmount(0.0000002134)).toContain('21.34');
            expect(formatBitcoinAmount(0.0000002134)).toContain(' sat');
            expect(formatBitcoinAmount(0.000000005)).toMatch(/0\.5.*sat/); // 0.5 sat
            expect(formatBitcoinAmount(0.000000001)).toMatch(/0\.1.*sat/); // 0.1 sat
        });

        it('should never show 0 sat for positive BTC amounts', () => {
            const tinyBtc = 0.0000000001; // 0.01 sat
            expect(formatBitcoinAmount(tinyBtc)).toBe('0.01 sat');
        });

        it('formats amounts below 0.01 sat as a short coefficient and 1000× unit', () => {
            const asBtc = (sats: number) => sats / 100_000_000;
            const examples: [number, string][] = [
                [0.0128, '0.0128 sat'],
                [0.00128, '1.28 msat'],
                [1.28e-6, '1.28 \u03BCsat'],
                [1.28e-9, '1.28 nsat'],
                // 1.28e-17 sat = 12.8 atto-satoshi. 1.28e-20 sat = 12.8 zepto-satoshi.
                [1.28e-17, '12.80 asat'],
                [1.28e-20, '12.80 zsat']
            ];
            for (const [sats, expected] of examples) {
                const formatted = formatBitcoinAmount(asBtc(sats));
                expect(formatted).toBe(expected);
                expect(formatted).not.toMatch(/e[+-]/i);
            }
            expect(formatChartBitcoin(asBtc(0.00128))).toBe('1.28 msat');
        });

        it('keeps the minus on the coefficient for a negative amount below 0.01 sat', () => {
            const formatted = formatBitcoinAmount(-0.00128 / 100_000_000);
            expect(formatted).toBe('-1.28 msat');
            expect(formatted).not.toMatch(/e[+-]/i);
        });

        it('uses a distinct suffix every 1000× from milli-sat through 10^-63', () => {
            const asBtc = (sats: number) => sats / 100_000_000;
            for (const tier of SATOSHI_SUB_UNIT_TIERS) {
                const formatted = formatBitcoinAmount(asBtc(1.28 * 10 ** tier.exponent));
                expect(formatted).toBe(`1.28 ${tier.suffix}`);
                expect(formatted).not.toMatch(/e[+-]/i);
            }
            const belowFloor = formatBitcoinAmount(asBtc(1.28e-66));
            const floorSuffix = SATOSHI_SUB_UNIT_TIERS[SATOSHI_SUB_UNIT_TIERS.length - 1].suffix;
            expect(belowFloor).toBe(`0.00 ${floorSuffix}`);
            expect(belowFloor).not.toMatch(/e[+-]/i);
        });

        it('should display BTC (not sat) for amounts >= 0.001', () => {
            expect(formatBitcoinAmount(0.001)).toBe('₿0.001');
            expect(formatBitcoinAmount(0.01)).toBe('₿0.01');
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
            expect(display.formatUSD(1e15)).toBe('$1.00Qa');
            expect(display.formatUSD(1e18)).toBe('$1.00Qi');
            expect(display.formatUSD(1e21)).toBe('$1.00Sx');
            expect(display.formatUSD(1e24)).toBe('$1.00Sp');
            // 1e27 is not FP-exact; rounding can sit just under 10^27 so use a margin that clears O tier after 5-sig rounding.
            expect(display.formatUSD(1.0001e27)).toBe('$1.00O');
            expect(display.formatUSD(1.0001e30)).toBe('$1.00No');
            expect(display.formatUSD(4.475e41)).toBe('$447.50Dd');
            expect(display.formatUSD(4.475e41)).not.toMatch(/e[+-]/i);
        });

        it('should format negative amounts with same units and commas as positives', () => {
            const display = new CurrencyDisplay('fiat');
            expect(display.formatUSD(-100)).toBe('-$100.00');
            expect(display.formatUSD(-999.5)).toBe('-$999.50');
            expect(display.formatUSD(-81243.5)).toBe('-$81.24K');
            expect(display.formatUSD(-1322300000)).toBe('-$1.32B');
            expect(display.formatUSD(-1000)).toBe('-$1.00K');
            expect(display.formatUSD(-1_000_000)).toBe('-$1.00M');
            expect(display.formatUSD(-50000)).toBe('-$50.00K');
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

        it('should return BTC-only when macro.monetaryStandard === "bitcoin" (no dual currency)', () => {
            const display = new CurrencyDisplay('fiat');
            const macroBtc: MacroState = { ...macro, monetaryStandard: 'bitcoin' };
            const result = display.formatDual(1, btcPrice, macroBtc);
            expect(result).toBe('₿1');
            expect(result).not.toContain('$');
        });
    });

    describe('bitcoin standard', () => {
        it('should format as BTC only when macro.monetaryStandard === "bitcoin" (amount is already BTC)', () => {
            const display = new CurrencyDisplay('fiat');
            const macroBtc: MacroState = { ...macro, monetaryStandard: 'bitcoin' };
            expect(display.format(0.01, btcPrice, macroBtc)).toBe('₿0.01');
            expect(display.format(1, btcPrice, macroBtc)).toBe('₿1');
            expect(display.format(1000, btcPrice, macroBtc)).toBe('₿1,000');
        });

        it('should return ₿0 for null/NaN when macro.monetaryStandard === "bitcoin"', () => {
            const display = new CurrencyDisplay('fiat');
            const macroBtc: MacroState = { ...macro, monetaryStandard: 'bitcoin' };
            expect(display.format(null, btcPrice, macroBtc)).toBe('₿0');
        });
    });

    describe('getBtcPrice', () => {
        it('should get BTC price from macro state when globalGdp/supply are missing', () => {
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

        it('should return supply-consistent price when globalGdp and btcCirculatingSupply are set (fiat)', () => {
            const display = new CurrencyDisplay('bitcoin');
            const macroWithSupply: MacroState = {
                ...macro,
                globalGdp: 100_000_000_000_000,
                btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
                assetPrices: { ...macro.assetPrices, bitcoin: 100_000 }
            };
            const price = display.getBtcPrice(macroWithSupply);
            const globalWealth = 100_000_000_000_000 * 4;
            const supplyConsistent = globalWealth / BTC_AVAILABLE_SUPPLY;
            expect(price).toBeGreaterThanOrEqual(supplyConsistent);
            expect(price).toBeGreaterThanOrEqual(100_000);
        });

        it('should use allocable supply for price under bitcoin standard', () => {
            const display = new CurrencyDisplay('bitcoin');
            const supply = BTC_AVAILABLE_SUPPLY;
            const allocableSupply = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const macroBtcStandard: MacroState = {
                ...macro,
                monetaryStandard: 'bitcoin',
                globalGdp: 100_000_000_000_000,
                btcCirculatingSupply: supply,
                assetPrices: { ...macro.assetPrices, bitcoin: 100_000 }
            };
            const price = display.getBtcPrice(macroBtcStandard);
            const globalWealth = 100_000_000_000_000 * 4;
            const supplyConsistentAllocable = globalWealth / allocableSupply;
            expect(price).toBeGreaterThanOrEqual(supplyConsistentAllocable);
            expect(price).toBeGreaterThanOrEqual(100_000);
            expect(price).toBe(supplyConsistentAllocable);
        });

        it('should return asset price when supply-consistent is lower (small economy)', () => {
            const display = new CurrencyDisplay('bitcoin');
            const macroSmallEconomy: MacroState = {
                ...macro,
                globalGdp: 1_000_000_000,
                btcCirculatingSupply: 21_000_000,
                assetPrices: { ...macro.assetPrices, bitcoin: 100_000 }
            };
            const price = display.getBtcPrice(macroSmallEconomy);
            expect(price).toBe(100_000);
        });
    });

    describe('BTC display throws when amount exceeds allocable supply', () => {
        it('should throw when converted BTC exceeds btcCirculatingSupply (macro provided)', () => {
            const display = new CurrencyDisplay('bitcoin');
            const supply = BTC_AVAILABLE_SUPPLY;
            const macroWithSupply: MacroState = {
                ...macro,
                globalGdp: 100_000_000_000_000,
                btcCirculatingSupply: supply,
                assetPrices: { ...macro.assetPrices, bitcoin: 100_000 }
            };
            const displayPrice = display.getBtcPrice(macroWithSupply);
            const hugeFiat = 1e18;
            const result = display.format(hugeFiat, displayPrice, macroWithSupply);
            expect(result).toMatch(/exceeds supply \(max /);
        });

        it('should return fallback when converted BTC exceeds supply (macro has no btcCirculatingSupply)', () => {
            const display = new CurrencyDisplay('bitcoin');
            const btcPrice = 1;
            const hugeFiat = 1e20;
            const result = display.format(hugeFiat, btcPrice);
            expect(result).toMatch(/exceeds supply \(max /);
        });

        it('should return fallback when amount exceeds allocable supply under bitcoin standard', () => {
            const display = new CurrencyDisplay('bitcoin');
            const supply = BTC_AVAILABLE_SUPPLY;
            const macroBtcStandard: MacroState = {
                ...macro,
                monetaryStandard: 'bitcoin',
                globalGdp: 100_000_000_000_000,
                btcCirculatingSupply: supply,
                assetPrices: { ...macro.assetPrices, bitcoin: 100_000 }
            };
            const displayPrice = display.getBtcPrice(macroBtcStandard);
            const hugeFiat = 1e18;
            const result = display.format(hugeFiat, displayPrice, macroBtcStandard);
            expect(result).toMatch(/exceeds supply \(max /);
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

describe('btcAmountExceedsDisplayCap', () => {
    it('does not flag float noise at the allocable ceiling', () => {
        const macro = {
            monetaryStandard: 'bitcoin' as const,
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
            assetPrices: { bitcoin: 100_000 }
        } as unknown as MacroState;
        const cap = getDisplayCapSupply(macro);
        expect(btcAmountExceedsDisplayCap(cap, cap)).toBe(false);
        expect(btcAmountExceedsDisplayCap(cap + 1e-9, cap)).toBe(false);
        expect(btcAmountExceedsDisplayCap(cap + 1, cap)).toBe(true);
    });
});

describe('formatBitcoinAmountOrThrow', () => {
    it('returns invalid message for non-finite btc', () => {
        expect(formatBitcoinAmountOrThrow(NaN, null, 'cash')).toContain('invalid');
        expect(formatBitcoinAmountOrThrow(Infinity, null, 'debt')).toContain('invalid');
    });

    it('formats negative btc (e.g. cash debt after bitcoin standard transition)', () => {
        expect(formatBitcoinAmountOrThrow(-1, null, 'netWorth')).toBe('₿-1');
        expect(formatBitcoinAmountOrThrow(-0.01, null, 'x')).toBe('₿-0.01');
    });

    it('returns exceeds supply message when btc over cap', () => {
        const macro = {
            monetaryStandard: 'bitcoin' as const,
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
            assetPrices: { bitcoin: 100_000 }
        } as unknown as MacroState;
        const cap = BTC_AVAILABLE_SUPPLY * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const result = formatBitcoinAmountOrThrow(cap + 1, macro, 'cash');
        expect(result).toContain('exceeds supply');
        expect(result).toContain('max');
    });

    it('formats amounts at the engineered ceiling without exceeds message', () => {
        const macro = {
            monetaryStandard: 'bitcoin' as const,
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
            assetPrices: { bitcoin: 100_000 }
        } as unknown as MacroState;
        const cap = getDisplayCapSupply(macro);
        const result = formatBitcoinAmountOrThrow(cap + 1e-9, macro, 'global GDP');
        expect(result).not.toContain('exceeds supply');
        expect(result.startsWith('₿')).toBe(true);
    });

    it('returns formatted btc when valid and under cap', () => {
        expect(formatBitcoinAmountOrThrow(1, null, 'x')).toBe('₿1');
        expect(formatBitcoinAmountOrThrow(0.5, null, 'x')).toBe('₿0.5');
    });

    it('with capMode none formats large nominal BTC (e.g. net worth above allocable pool)', () => {
        const macro = {
            monetaryStandard: 'bitcoin' as const,
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
            assetPrices: { bitcoin: 100_000 }
        } as unknown as MacroState;
        const allocableCap = BTC_AVAILABLE_SUPPLY * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const result = formatBitcoinAmountOrThrow(allocableCap * 5, macro, 'Net worth', 'none');
        expect(result).not.toContain('exceeds supply');
        expect(result.startsWith('₿')).toBe(true);
    });
});

describe('toNumeraireForDisplay', () => {
    it('returns amount unchanged when macro null or fiat', () => {
        expect(toNumeraireForDisplay(1000, null)).toBe(1000);
        expect(toNumeraireForDisplay(1000, undefined)).toBe(1000);
        const fiatMacro = { monetaryStandard: 'fiat' } as unknown as MacroState;
        expect(toNumeraireForDisplay(1000, fiatMacro)).toBe(1000);
    });

    it('converts to BTC when bitcoin standard and btcPerDollarAtTransition set', () => {
        const macro = {
            monetaryStandard: 'bitcoin' as const,
            btcPerDollarAtTransition: 0.00001,
            assetPrices: { bitcoin: 100_000 }
        } as unknown as MacroState;
        expect(toNumeraireForDisplay(100_000, macro)).toBe(1);
    });

    it('uses 1/assetPrices.bitcoin when btcPerDollarAtTransition not set', () => {
        const macro = {
            monetaryStandard: 'bitcoin' as const,
            btcPerDollarAtTransition: 0,
            assetPrices: { bitcoin: 50_000 }
        } as unknown as MacroState;
        expect(toNumeraireForDisplay(50_000, macro)).toBe(1);
    });
});

describe('toNumeraireForDisplayCost', () => {
    it('returns amount unchanged when fiat', () => {
        const fiatMacro = { monetaryStandard: 'fiat' } as unknown as MacroState;
        expect(toNumeraireForDisplayCost(1000, fiatMacro)).toBe(1000);
    });

    it('applies deflation when bitcoin standard', () => {
        const macro = {
            monetaryStandard: 'bitcoin' as const,
            btcPerDollarAtTransition: 0.00001,
            btcDeflationRate: 0.02,
            yearsOnBtcStandard: 1,
            assetPrices: { bitcoin: 100_000 }
        } as unknown as MacroState;
        const result = toNumeraireForDisplayCost(100_000, macro);
        expect(result).toBeLessThan(1);
        expect(result).toBeGreaterThan(0.9);
    });
});

describe('getBtcDisplayPrice', () => {
    it('returns FALLBACK_BTC_PRICE when macro is null or undefined', () => {
        expect(getBtcDisplayPrice(null)).toBe(100_000);
        expect(getBtcDisplayPrice(undefined)).toBe(100_000);
    });

    it('returns supply-consistent price when macro has globalGdp and supply', () => {
        const macro = {
            monetaryStandard: 'bitcoin' as const,
            globalGdp: 100_000_000_000_000,
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
            assetPrices: { bitcoin: 100_000 }
        } as unknown as MacroState;
        const price = getBtcDisplayPrice(macro);
        expect(price).toBeGreaterThanOrEqual(100_000);
    });
});

describe('formatChartBitcoin', () => {
    it('shows higher precision for sub-1 BTC values', () => {
        expect(formatChartBitcoin(0.009876)).toBe('₿0.009876');
        expect(formatChartBitcoin(0.01)).toBe('₿0.01');
    });

    it('formats tiny values in sats', () => {
        expect(formatChartBitcoin(0.0005)).toBe('50,000 sat');
    });

    it('uses compact two-letter tiers for very large BTC', () => {
        expect(formatChartBitcoin(1e15)).toBe('₿1.00Qa');
        expect(formatChartBitcoin(1e24)).toBe('₿1.00Sp');
        expect(formatChartBitcoin(2.5e41)).toBe('₿250.00Dd');
    });
});
