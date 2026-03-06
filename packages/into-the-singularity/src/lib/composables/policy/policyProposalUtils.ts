export function getProposalValues<T>(
    proposals: Map<string, T> | Record<string, T> | undefined
): T[] {
    if (!proposals) return [];
    if (proposals instanceof Map) return Array.from(proposals.values());
    return Object.values(proposals);
}
