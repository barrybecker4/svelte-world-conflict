import type { PendingPolicyQuestion, PolicyDecision } from '../types/policy';
import type { MacroState } from '../types';

/** Old policy question ids → current ids (migrated on load). */
export const POLICY_QUESTION_ID_RENAMES: Record<string, string> = {
    btc_self_custody_tax_regime: 'wealth_taxes'
};

export function resolvePolicyQuestionId(questionId: string): string {
    return POLICY_QUESTION_ID_RENAMES[questionId] ?? questionId;
}

export type PolicyIdMigrationTarget = {
    policyDecisions: Map<string, PolicyDecision>;
    policyOutcomeLedger?: Map<string, 'yes' | 'no'>;
    resolvedPolicyQuestionIds?: Set<string>;
    pendingPolicyQuestions?: PendingPolicyQuestion[];
};

function migrateOnePolicyId(
    target: PolicyIdMigrationTarget,
    oldId: string,
    newId: string
): void {
    const decision = target.policyDecisions.get(oldId);
    if (decision && !target.policyDecisions.has(newId)) {
        target.policyDecisions.set(newId, { ...decision, questionId: newId });
    }
    target.policyDecisions.delete(oldId);

    const ledger = target.policyOutcomeLedger;
    if (ledger) {
        const outcome = ledger.get(oldId);
        if (outcome !== undefined && !ledger.has(newId)) {
            ledger.set(newId, outcome);
        }
        ledger.delete(oldId);
    }

    const resolved = target.resolvedPolicyQuestionIds;
    if (resolved?.has(oldId)) {
        resolved.delete(oldId);
        resolved.add(newId);
    }

    for (const pq of target.pendingPolicyQuestions ?? []) {
        if (pq.question.id === oldId) {
            pq.question = { ...pq.question, id: newId };
        }
    }
}

/** Renames legacy policy question ids in macro policy state (in-place). */
export function migrateRenamedPolicyQuestionIds(target: PolicyIdMigrationTarget): void {
    for (const [oldId, newId] of Object.entries(POLICY_QUESTION_ID_RENAMES)) {
        migrateOnePolicyId(target, oldId, newId);
    }
}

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
