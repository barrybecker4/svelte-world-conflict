/** Secret bar / GuesserNav should show pegs (no Hide) after the match ends. */
export function shouldForceRevealSecret(input: { status: string }): boolean {
    return input.status === 'COMPLETED';
}
