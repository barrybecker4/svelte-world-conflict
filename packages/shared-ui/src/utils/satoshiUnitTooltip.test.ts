import { describe, expect, it } from 'vitest';
import { getSatoshiUnitTooltip, SATOSHI_SUB_UNIT_TIERS, splitTrailingSatUnit } from './satoshiUnitTooltip';

describe('getSatoshiUnitTooltip', () => {
    it('keeps the satoshi explanation on sat', () => {
        expect(getSatoshiUnitTooltip('sat')).toBe('sat = Satoshi. There are 100,000,000 Satoshis in a Bitcoin');
    });

    it('names milli, micro, and nano with the power of ten', () => {
        expect(getSatoshiUnitTooltip('msat')).toBe('Milli-satoshi (10^-3 satoshi)');
        expect(getSatoshiUnitTooltip('\u03BCsat')).toBe('Micro-satoshi (10^-6 satoshi)');
        expect(getSatoshiUnitTooltip('nsat')).toBe('Nano-satoshi (10^-9 satoshi)');
    });

    it('uses the same parenthetical form for smaller named and post-quecto units', () => {
        expect(getSatoshiUnitTooltip('asat')).toBe('Atto-satoshi (10^-18 satoshi)');
        const quecto = SATOSHI_SUB_UNIT_TIERS.find(tier => tier.exponent === -30);
        const belowQuecto = SATOSHI_SUB_UNIT_TIERS.find(tier => tier.exponent === -33);
        expect(quecto?.suffix).toBe('qsat');
        expect(getSatoshiUnitTooltip(quecto?.suffix)).toBe('Quecto-satoshi (10^-30 satoshi)');
        expect(belowQuecto?.suffix).toBe('aasat');
        expect(getSatoshiUnitTooltip(belowQuecto?.suffix)).toBe('(10^-33 satoshi)');
        expect(getSatoshiUnitTooltip('aksat')).toBe('(10^-63 satoshi)');
    });
});

describe('splitTrailingSatUnit', () => {
    it('accepts sat and any shorter unit that ends in sat', () => {
        expect(splitTrailingSatUnit('10,000 sat')).toEqual({ number: '10,000', unit: 'sat' });
        expect(splitTrailingSatUnit('1.28 msat')).toEqual({ number: '1.28', unit: 'msat' });
        expect(splitTrailingSatUnit('1.28 \u03BCsat')).toEqual({ number: '1.28', unit: '\u03BCsat' });
        expect(splitTrailingSatUnit('12.80 asat')).toEqual({ number: '12.80', unit: 'asat' });
        expect(splitTrailingSatUnit('-1.28 nsat')).toEqual({ number: '-1.28', unit: 'nsat' });
    });

    it('leaves fiat and bitcoin symbols alone', () => {
        expect(splitTrailingSatUnit('$12.4M')).toBeNull();
        expect(splitTrailingSatUnit('\u20BF0.01')).toBeNull();
    });
});
