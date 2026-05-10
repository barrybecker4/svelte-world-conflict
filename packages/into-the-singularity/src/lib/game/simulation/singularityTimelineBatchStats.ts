import {
    SINGULARITY_BATCH_POLICY_SCENARIOS,
    type BtcTransitionReasonId,
    type PathBatchStats,
    type SingularityBatchLeadingCompany,
    type SingularityBatchMacroCurrencyContext,
    type SingularityBatchPolicyScenario,
    type SingularityTimelineRunResult
} from './singularityTimelineBatchTypes';

/** Approximate headline calendar year of singularity from run start constant. */
export function singularityResultCalendarYear(result: Pick<SingularityTimelineRunResult, 'singularityDays'>): number {
    return 2026 + result.singularityDays / 365.25;
}

export function bitcoinTransitionGateCalendarYear(days: number | null): number | null {
    if (days == null || !Number.isFinite(days)) return null;
    return 2026 + days / 365.25;
}

export function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2 : (sorted[mid] ?? 0);
}

export function percentile(values: number[], p: number): number {
    if (values.length === 0) return Number.NaN;
    const sorted = [...values].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
    return sorted[idx] ?? Number.NaN;
}

export function summarizePathRows(
    rows: Array<{
        scenario: SingularityBatchPolicyScenario;
        singularityDays: number;
        bitcoinTransitionGateDays?: number | null;
        btcEmergencyPath?: boolean | null;
        btcTransitionReasons?: BtcTransitionReasonId[];
        leadingCompany?: SingularityBatchLeadingCompany | null;
        macroCurrency?: SingularityBatchMacroCurrencyContext | null;
    }>
): Map<SingularityBatchPolicyScenario, PathBatchStats> {
    const byScenario = new Map<SingularityBatchPolicyScenario, number[]>();
    const btcByScenario = new Map<SingularityBatchPolicyScenario, number[]>();
    const btcEmergencyByScenario = new Map<SingularityBatchPolicyScenario, number>();
    const btcGradualByScenario = new Map<SingularityBatchPolicyScenario, number>();
    const btcUnknownByScenario = new Map<SingularityBatchPolicyScenario, number>();
    const btcReasonCountsByScenario = new Map<SingularityBatchPolicyScenario, Map<BtcTransitionReasonId, number>>();
    const sumLeadingNwFiat = new Map<SingularityBatchPolicyScenario, number>();
    const sumLeadingValFiat = new Map<SingularityBatchPolicyScenario, number>();
    const sumLeadingCashFiat = new Map<SingularityBatchPolicyScenario, number>();
    const sumLeadingNwBtcDisp = new Map<SingularityBatchPolicyScenario, number>();
    const sumLeadingValBtcDisp = new Map<SingularityBatchPolicyScenario, number>();
    const sumLeadingCashBtcDisp = new Map<SingularityBatchPolicyScenario, number>();
    const leadingFiatCountByScenario = new Map<SingularityBatchPolicyScenario, number>();
    const leadingBtcDispCountByScenario = new Map<SingularityBatchPolicyScenario, number>();
    for (const s of SINGULARITY_BATCH_POLICY_SCENARIOS) {
        byScenario.set(s, []);
        btcByScenario.set(s, []);
        btcEmergencyByScenario.set(s, 0);
        btcGradualByScenario.set(s, 0);
        btcUnknownByScenario.set(s, 0);
        btcReasonCountsByScenario.set(s, new Map());
        sumLeadingNwFiat.set(s, 0);
        sumLeadingValFiat.set(s, 0);
        sumLeadingCashFiat.set(s, 0);
        sumLeadingNwBtcDisp.set(s, 0);
        sumLeadingValBtcDisp.set(s, 0);
        sumLeadingCashBtcDisp.set(s, 0);
        leadingFiatCountByScenario.set(s, 0);
        leadingBtcDispCountByScenario.set(s, 0);
    }
    for (const r of rows) {
        byScenario.get(r.scenario)?.push(r.singularityDays);
        const b = r.bitcoinTransitionGateDays ?? null;
        if (b != null) btcByScenario.get(r.scenario)?.push(b);
        if (r.btcEmergencyPath == null) {
            btcUnknownByScenario.set(r.scenario, (btcUnknownByScenario.get(r.scenario) ?? 0) + 1);
        } else if (r.btcEmergencyPath) {
            btcEmergencyByScenario.set(r.scenario, (btcEmergencyByScenario.get(r.scenario) ?? 0) + 1);
        } else {
            btcGradualByScenario.set(r.scenario, (btcGradualByScenario.get(r.scenario) ?? 0) + 1);
        }
        const reasonCounts = btcReasonCountsByScenario.get(r.scenario);
        if (reasonCounts) {
            for (const reason of r.btcTransitionReasons ?? []) {
                reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
            }
        }
        const lc = r.leadingCompany;
        const macro = r.macroCurrency;
        if (lc) {
            if (!macro) {
                leadingFiatCountByScenario.set(r.scenario, (leadingFiatCountByScenario.get(r.scenario) ?? 0) + 1);
                sumLeadingNwFiat.set(r.scenario, (sumLeadingNwFiat.get(r.scenario) ?? 0) + lc.netWorth);
                sumLeadingValFiat.set(r.scenario, (sumLeadingValFiat.get(r.scenario) ?? 0) + lc.valuation);
                sumLeadingCashFiat.set(r.scenario, (sumLeadingCashFiat.get(r.scenario) ?? 0) + lc.cash);
            } else {
                const std = macro.monetaryStandard;
                if (std === 'fiat') {
                    leadingFiatCountByScenario.set(r.scenario, (leadingFiatCountByScenario.get(r.scenario) ?? 0) + 1);
                    sumLeadingNwFiat.set(r.scenario, (sumLeadingNwFiat.get(r.scenario) ?? 0) + lc.netWorth);
                    sumLeadingValFiat.set(r.scenario, (sumLeadingValFiat.get(r.scenario) ?? 0) + lc.valuation);
                    sumLeadingCashFiat.set(r.scenario, (sumLeadingCashFiat.get(r.scenario) ?? 0) + lc.cash);
                } else if (std === 'bitcoin') {
                    leadingBtcDispCountByScenario.set(r.scenario, (leadingBtcDispCountByScenario.get(r.scenario) ?? 0) + 1);
                    sumLeadingNwBtcDisp.set(r.scenario, (sumLeadingNwBtcDisp.get(r.scenario) ?? 0) + lc.netWorth);
                    sumLeadingValBtcDisp.set(r.scenario, (sumLeadingValBtcDisp.get(r.scenario) ?? 0) + lc.valuation);
                    sumLeadingCashBtcDisp.set(r.scenario, (sumLeadingCashBtcDisp.get(r.scenario) ?? 0) + lc.cash);
                } else if (std === 'transitional') {
                    const p = macro.assetPrices?.bitcoin;
                    if (p != null && p > 0 && Number.isFinite(p)) {
                        leadingBtcDispCountByScenario.set(
                            r.scenario,
                            (leadingBtcDispCountByScenario.get(r.scenario) ?? 0) + 1
                        );
                        sumLeadingNwBtcDisp.set(r.scenario, (sumLeadingNwBtcDisp.get(r.scenario) ?? 0) + lc.netWorth / p);
                        sumLeadingValBtcDisp.set(
                            r.scenario,
                            (sumLeadingValBtcDisp.get(r.scenario) ?? 0) + lc.valuation / p
                        );
                        sumLeadingCashBtcDisp.set(r.scenario, (sumLeadingCashBtcDisp.get(r.scenario) ?? 0) + lc.cash / p);
                    } else {
                        leadingFiatCountByScenario.set(r.scenario, (leadingFiatCountByScenario.get(r.scenario) ?? 0) + 1);
                        sumLeadingNwFiat.set(r.scenario, (sumLeadingNwFiat.get(r.scenario) ?? 0) + lc.netWorth);
                        sumLeadingValFiat.set(r.scenario, (sumLeadingValFiat.get(r.scenario) ?? 0) + lc.valuation);
                        sumLeadingCashFiat.set(r.scenario, (sumLeadingCashFiat.get(r.scenario) ?? 0) + lc.cash);
                    }
                } else {
                    leadingFiatCountByScenario.set(r.scenario, (leadingFiatCountByScenario.get(r.scenario) ?? 0) + 1);
                    sumLeadingNwFiat.set(r.scenario, (sumLeadingNwFiat.get(r.scenario) ?? 0) + lc.netWorth);
                    sumLeadingValFiat.set(r.scenario, (sumLeadingValFiat.get(r.scenario) ?? 0) + lc.valuation);
                    sumLeadingCashFiat.set(r.scenario, (sumLeadingCashFiat.get(r.scenario) ?? 0) + lc.cash);
                }
            }
        }
    }
    const out = new Map<SingularityBatchPolicyScenario, PathBatchStats>();
    for (const scenario of SINGULARITY_BATCH_POLICY_SCENARIOS) {
        const days = byScenario.get(scenario) ?? [];
        if (days.length === 0) continue;
        const years = days.map(d => singularityResultCalendarYear({ singularityDays: d }));
        const btc = btcByScenario.get(scenario) ?? [];
        const btcMed = btc.length === 0 ? null : median(btc);
        const runsWithBtcEmergencyPath = btcEmergencyByScenario.get(scenario) ?? 0;
        const runsWithBtcGradualPath = btcGradualByScenario.get(scenario) ?? 0;
        const runsWithBtcPathUnknown = btcUnknownByScenario.get(scenario) ?? 0;
        const gateRuns = runsWithBtcEmergencyPath + runsWithBtcGradualPath;
        const reasonCounts = btcReasonCountsByScenario.get(scenario) ?? new Map<BtcTransitionReasonId, number>();
        const lcBtcN = leadingBtcDispCountByScenario.get(scenario) ?? 0;
        const lcFiatN = leadingFiatCountByScenario.get(scenario) ?? 0;
        const lcN = lcBtcN + lcFiatN;
        out.set(scenario, {
            scenario,
            n: days.length,
            medianDays: median(days),
            medianCalendarYear: median(years),
            minYear: Math.min(...years),
            maxYear: Math.max(...years),
            p25Year: percentile(years, 0.25),
            p75Year: percentile(years, 0.75),
            medianBitcoinTransitionGateDays: btcMed,
            medianBitcoinTransitionGateYear: btcMed == null ? null : bitcoinTransitionGateCalendarYear(btcMed),
            runsWithBitcoinTransitionGate: btc.length,
            runsWithBtcEmergencyPath,
            runsWithBtcGradualPath,
            runsWithBtcPathUnknown,
            emergencyShareOfGateRuns: gateRuns > 0 ? runsWithBtcEmergencyPath / gateRuns : null,
            gradualShareOfGateRuns: gateRuns > 0 ? runsWithBtcGradualPath / gateRuns : null,
            btcCrisisReasonCounts: {
                sovereign_debt_crisis_low_confidence: reasonCounts.get('sovereign_debt_crisis_low_confidence') ?? 0,
                fiat_confidence_collapse: reasonCounts.get('fiat_confidence_collapse') ?? 0,
                extreme_cumulative_inflation: reasonCounts.get('extreme_cumulative_inflation') ?? 0,
                debt_overhang_with_weak_fiat: reasonCounts.get('debt_overhang_with_weak_fiat') ?? 0,
                inflation_spike_with_weak_fiat: reasonCounts.get('inflation_spike_with_weak_fiat') ?? 0
            },
            runsWithLeadingCompany: lcN,
            runsLeadingCompanyFiatBook: lcFiatN,
            runsLeadingCompanyBtcDisplayBook: lcBtcN,
            avgLeadingNetWorthUsd: lcFiatN > 0 ? (sumLeadingNwFiat.get(scenario) ?? 0) / lcFiatN : null,
            avgLeadingValuationUsd: lcFiatN > 0 ? (sumLeadingValFiat.get(scenario) ?? 0) / lcFiatN : null,
            avgLeadingCashUsd: lcFiatN > 0 ? (sumLeadingCashFiat.get(scenario) ?? 0) / lcFiatN : null,
            avgLeadingNetWorthBtc: lcBtcN > 0 ? (sumLeadingNwBtcDisp.get(scenario) ?? 0) / lcBtcN : null,
            avgLeadingValuationBtc: lcBtcN > 0 ? (sumLeadingValBtcDisp.get(scenario) ?? 0) / lcBtcN : null,
            avgLeadingCashBtc: lcBtcN > 0 ? (sumLeadingCashBtcDisp.get(scenario) ?? 0) / lcBtcN : null
        });
    }
    return out;
}
