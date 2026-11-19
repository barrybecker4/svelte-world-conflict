/**
 * Policy dialog image paths (affirmative outcome).
 * Convention: static/policy/<policyId>.jpg is served as /policy/<policyId>.jpg.
 * Add a file to static/policy/ named by policy id to show an image in the policy modal.
 */
import { getStaticImagePath } from '#lib/game/utils/imagePaths.js';
import { resolvePolicyQuestionId } from './policyOutcomeLedger';

export function getPolicyImagePath(policyId: string): string {
    return getStaticImagePath('policy', resolvePolicyQuestionId(policyId));
}
