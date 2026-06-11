// Policy question API - filtering by milestone and requirements

import type { PolicyQuestion, PolicyDecision } from '../types/policy';
import { getResolvedPolicyOutcome } from './policyOutcomeLedger';
import { meetsPolicyMacroRequirements, type PolicyMacroGateContext } from './policyMacroRequirements';
import { POLICY_QUESTIONS } from './questions';

export { POLICY_QUESTIONS };

/**
 * Get policy questions for a milestone that have met their dependency requirements
 */
export function getPolicyQuestionsForMilestone(
    milestoneId: string,
    policyDecisions: Map<string, PolicyDecision>,
    policyOutcomeLedger?: Map<string, 'yes' | 'no'>,
    macroGateContext?: PolicyMacroGateContext
): PolicyQuestion[] {
    const macroLike = { policyDecisions, policyOutcomeLedger };
    return POLICY_QUESTIONS.filter(q => {
        if (q.milestoneId !== milestoneId) return false;
        for (const req of q.requirements) {
            const outcome = getResolvedPolicyOutcome(macroLike, req.decisionId);
            if (!outcome || outcome !== req.value) return false;
        }
        return meetsPolicyMacroRequirements(q, macroGateContext);
    });
}
