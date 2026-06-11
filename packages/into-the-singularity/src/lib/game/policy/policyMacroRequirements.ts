import type { PolicyMacroRequirement, PolicyQuestion } from '../types/policy';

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
