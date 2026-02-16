/**
 * Policy dialog image paths (affirmative outcome).
 * Convention: static/policy/<policyId>.jpg is served as /policy/<policyId>.jpg.
 * Add a file to static/policy/ named by policy id to show an image in the policy modal.
 */
const POLICY_IMAGE_EXT = '.jpg';

export function getPolicyImagePath(policyId: string): string {
    return `/policy/${policyId}${POLICY_IMAGE_EXT}`;
}
