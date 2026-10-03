const SATOSHI_TOOLTIP = 'sat = Satoshi. There are 100,000,000 Satoshis in a Bitcoin';

export type SatoshiSubUnitTier = {
    /** Power of ten relative to one satoshi. Milli is -3. */
    exponent: number;
    suffix: string;
    tooltip: string;
};

function namedTier(exponent: number, symbol: string, name: string): SatoshiSubUnitTier {
    return {
        exponent,
        suffix: `${symbol}sat`,
        tooltip: `${name}-satoshi (10^${exponent} satoshi)`
    };
}

/** Past quecto there is no SI name. The suffix is a short code; the tooltip is the power of ten. */
function extendedTier(exponent: number, code: string): SatoshiSubUnitTier {
    return {
        exponent,
        suffix: `${code}sat`,
        tooltip: `(10^${exponent} satoshi)`
    };
}

/**
 * 1000× steps below one satoshi, largest unit first, through 10^-63.
 * The formatter emits `suffix`; this module owns the tooltip copy.
 */
export const SATOSHI_SUB_UNIT_TIERS: readonly SatoshiSubUnitTier[] = [
    namedTier(-3, 'm', 'Milli'),
    namedTier(-6, '\u03BC', 'Micro'),
    namedTier(-9, 'n', 'Nano'),
    namedTier(-12, 'p', 'Pico'),
    namedTier(-15, 'f', 'Femto'),
    namedTier(-18, 'a', 'Atto'),
    namedTier(-21, 'z', 'Zepto'),
    namedTier(-24, 'y', 'Yocto'),
    namedTier(-27, 'r', 'Ronto'),
    namedTier(-30, 'q', 'Quecto'),
    extendedTier(-33, 'aa'),
    extendedTier(-36, 'ab'),
    extendedTier(-39, 'ac'),
    extendedTier(-42, 'ad'),
    extendedTier(-45, 'ae'),
    extendedTier(-48, 'af'),
    extendedTier(-51, 'ag'),
    extendedTier(-54, 'ah'),
    extendedTier(-57, 'ai'),
    extendedTier(-60, 'aj'),
    extendedTier(-63, 'ak')
];

const TOOLTIP_BY_SUFFIX = new Map(SATOSHI_SUB_UNIT_TIERS.map(tier => [tier.suffix, tier.tooltip]));

export function getSatoshiUnitTooltip(unit: string | null | undefined): string | undefined {
    if (unit == null || unit === '') return undefined;
    if (unit === 'sat') return SATOSHI_TOOLTIP;
    return TOOLTIP_BY_SUFFIX.get(unit);
}

/** Split `10,000 sat` / `1.28 μsat` into the coefficient and the trailing `*sat` unit. */
export function splitTrailingSatUnit(value: string): { number: string; unit: string } | null {
    const match = /^(.*\S)\s+(\S*sat)$/u.exec(value);
    if (!match) return null;
    return { number: match[1], unit: match[2] };
}
