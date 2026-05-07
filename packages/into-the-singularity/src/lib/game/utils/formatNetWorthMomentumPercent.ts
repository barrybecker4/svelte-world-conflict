/** Cap displayed momentum when baselines trip pathological percentages. */
export const NET_WORTH_MOMENTUM_DISPLAY_CAP = 9_999.9;

export function clampNetWorthMomentumPercent(pct: number): number {
    if (!Number.isFinite(pct)) return 0;
    return Math.max(-NET_WORTH_MOMENTUM_DISPLAY_CAP, Math.min(NET_WORTH_MOMENTUM_DISPLAY_CAP, pct));
}

function rawNetWorthMomentumPercent(
    netWorth: number | null | undefined,
    valuationAtStartOfYear: number | null | undefined
): number | null {
    const nw = netWorth ?? 0;
    const base = valuationAtStartOfYear ?? 0;
    if (!(base > 0) || !Number.isFinite(nw)) return null;
    const pct = ((nw - base) / base) * 100;
    return Number.isFinite(pct) ? pct : null;
}

/** World / summary panels: unsigned except leading minus when negative; extreme values capped with a trailing "+" marker. */
export function formatNetWorthMomentumPercent(
    netWorth: number | null | undefined,
    valuationAtStartOfYear: number | null | undefined
): string {
    const raw = rawNetWorthMomentumPercent(netWorth, valuationAtStartOfYear);
    if (raw == null) return 'n/a';
    const cap = NET_WORTH_MOMENTUM_DISPLAY_CAP;
    if (raw > cap) return `${cap.toFixed(1)}%+`;
    if (raw < -cap) return `-${cap.toFixed(1)}%+`;
    return `${raw >= 0 ? '' : '-'}${Math.abs(raw).toFixed(1)}%`;
}

/** Standing board / tooltips that prefer explicit +/- prefixes. */
export function formatSignedNetWorthMomentumPercent(
    netWorth: number | null | undefined,
    valuationAtStartOfYear: number | null | undefined
): string {
    const raw = rawNetWorthMomentumPercent(netWorth, valuationAtStartOfYear);
    if (raw == null) return 'n/a';
    const cap = NET_WORTH_MOMENTUM_DISPLAY_CAP;
    if (raw > cap) return `+${cap.toFixed(1)}%+`;
    if (raw < -cap) return `-${cap.toFixed(1)}%+`;
    return `${raw >= 0 ? '+' : '-'}${Math.abs(raw).toFixed(1)}%`;
}
