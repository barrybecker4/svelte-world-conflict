// Policy question API - filtering by milestone and requirements

import type { PolicyQuestion, PolicyDecision } from '../types/policy';
import { POLICY_QUESTIONS } from './policyQuestionsData';

export { POLICY_QUESTIONS };

/**
 * Get policy questions for a milestone that have met their dependency requirements
 */
export function getPolicyQuestionsForMilestone(
    milestoneId: string,
    policyDecisions: Map<string, PolicyDecision>
): PolicyQuestion[] {
    return POLICY_QUESTIONS.filter(q => {
        if (q.milestoneId !== milestoneId) return false;
        for (const req of q.requirements) {
            const decision = policyDecisions.get(req.decisionId);
            if (!decision || decision.outcome !== req.value) return false;
        }
        return true;
    });
}
