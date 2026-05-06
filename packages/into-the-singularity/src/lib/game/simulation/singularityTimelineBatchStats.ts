import {
    SINGULARITY_BATCH_POLICY_SCENARIOS,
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
    }>
): Map<SingularityBatchPolicyScenario, PathBatchStats> {
    const byScenario = new Map<SingularityBatchPolicyScenario, number[]>();
    const btcByScenario = new Map<SingularityBatchPolicyScenario, number[]>();
    for (const s of SINGULARITY_BATCH_POLICY_SCENARIOS) {
        byScenario.set(s, []);
        btcByScenario.set(s, []);
    }
    for (const r of rows) {
        byScenario.get(r.scenario)?.push(r.singularityDays);
        const b = r.bitcoinTransitionGateDays ?? null;
        if (b != null) btcByScenario.get(r.scenario)?.push(b);
    }
    const out = new Map<SingularityBatchPolicyScenario, PathBatchStats>();
    for (const scenario of SINGULARITY_BATCH_POLICY_SCENARIOS) {
        const days = byScenario.get(scenario) ?? [];
        if (days.length === 0) continue;
        const years = days.map(d => singularityResultCalendarYear({ singularityDays: d }));
        const btc = btcByScenario.get(scenario) ?? [];
        const btcMed = btc.length === 0 ? null : median(btc);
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
            runsWithBitcoinTransitionGate: btc.length
        });
    }
    return out;
}
