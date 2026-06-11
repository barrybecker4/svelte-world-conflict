import type { PolicyMacroRequirement, PolicyQuestion } from '../types/policy';
import { POLICY_QUESTIONS } from './policyQuestionsData';

export type PolicyMacroGateContext = {
    fiatConfidence: number;
};

export function meetsPolicyMacroRequirements(
    question: PolicyQuestion,
    macro?: PolicyMacroGateContext
): boolean {
    const reqs = question.macroRequirements;
    if (!reqs?.length) return true;
    if (macro == null) return false;

    for (const req of reqs) {
        if (!meetsOnePolicyMacroRequirement(req, macro)) return false;
    }
    return true;
}

function meetsOnePolicyMacroRequirement(req: PolicyMacroRequirement, macro: PolicyMacroGateContext): boolean {
    if (req.field === 'fiatConfidence') {
        return macro.fiatConfidence < req.below;
    }
    return false;
}

export function buildPolicyMacroGateContext(macro: {
    fiatConfidence?: number;
}): PolicyMacroGateContext | undefined {
    if (macro.fiatConfidence == null) return undefined;
    return { fiatConfidence: macro.fiatConfidence };
}

/** Pending rows may carry stale embedded question defs; prefer the live catalog for gating. */
export function policyQuestionForMacroGate(question: PolicyQuestion): PolicyQuestion {
    return POLICY_QUESTIONS.find(q => q.id === question.id) ?? question;
}
