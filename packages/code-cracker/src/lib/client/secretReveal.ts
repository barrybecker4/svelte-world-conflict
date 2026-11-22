/** Master Secret bar should show pegs (no Hide) after a cracked win. */
export function shouldForceRevealSecret(input: {
    status: string;
    noWinner: boolean;
}): boolean {
    return input.status === 'COMPLETED' && !input.noWinner;
}
