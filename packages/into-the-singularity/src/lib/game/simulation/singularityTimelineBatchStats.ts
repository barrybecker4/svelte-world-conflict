import {
    SINGULARITY_BATCH_POLICY_SCENARIOS,
    type BtcTransitionReasonId,
    type PathBatchStats,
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
    }>
): Map<SingularityBatchPolicyScenario, PathBatchStats> {
    const byScenario = new Map<SingularityBatchPolicyScenario, number[]>();
    const btcByScenario = new Map<SingularityBatchPolicyScenario, number[]>();
    const btcEmergencyByScenario = new Map<SingularityBatchPolicyScenario, number>();
    const btcGradualByScenario = new Map<SingularityBatchPolicyScenario, number>();
    const btcUnknownByScenario = new Map<SingularityBatchPolicyScenario, number>();
    const btcReasonCountsByScenario = new Map<SingularityBatchPolicyScenario, Map<BtcTransitionReasonId, number>>();
    for (const s of SINGULARITY_BATCH_POLICY_SCENARIOS) {
        byScenario.set(s, []);
        btcByScenario.set(s, []);
        btcEmergencyByScenario.set(s, 0);
        btcGradualByScenario.set(s, 0);
        btcUnknownByScenario.set(s, 0);
        btcReasonCountsByScenario.set(s, new Map());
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
            }
        });
    }
    return out;
}
