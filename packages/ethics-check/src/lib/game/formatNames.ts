/** Join names for waiting copy: "A", "A and B", or "A, B, and C". */
export function formatNameList(names: string[]): string {
    if (names.length === 0) return 'the other players';
    if (names.length === 1) return names[0]!;
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
}

export function waitingToChallengeOrPass(names: string[]): string {
    return `Waiting for ${formatNameList(names)} to challenge or accept`;
}
