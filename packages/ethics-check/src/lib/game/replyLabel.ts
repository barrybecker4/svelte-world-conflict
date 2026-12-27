export function replyLabel(reply: unknown): string {
    if (reply === 'YES') return 'Yes';
    if (reply === 'NO') return 'No';
    if (reply === 'DEPENDS') return 'Depends';
    return 'Hidden';
}

export function verdictLabel(verdict: unknown): string {
    return verdict === 'SINCERE' ? 'Sincere' : 'Bluff';
}
