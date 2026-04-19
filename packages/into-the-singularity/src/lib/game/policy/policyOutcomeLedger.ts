import type { PolicyDecision } from '../types/policy';
import type { MacroState } from '../types';

/** Never pruned — preserves yes/no for dependency checks after `policyDecisions` cap removes old rows. */
export type PolicyOutcomeReadableMacro = Pick<MacroState, 'policyDecisions' | 'policyOutcomeLedger'>;

export function getResolvedPolicyOutcome(
    macro: PolicyOutcomeReadableMacro,
    decisionId: string
): 'yes' | 'no' | undefined {
    return macro.policyOutcomeLedger?.get(decisionId) ?? macro.policyDecisions?.get(decisionId)?.outcome;
}

/** Deserialize + backfill from current `policyDecisions` (handles older saves without a ledger). */
export function mergePolicyOutcomeLedger(
    raw: unknown,
    policyDecisions: Map<string, PolicyDecision>
): Map<string, 'yes' | 'no'> {
    const m = new Map<string, 'yes' | 'no'>();
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
            if (v === 'yes' || v === 'no') m.set(k, v);
        }
    }
    for (const [id, d] of policyDecisions) {
        if (!m.has(id) && (d.outcome === 'yes' || d.outcome === 'no')) {
            m.set(id, d.outcome);
        }
    }
    return m;
}
