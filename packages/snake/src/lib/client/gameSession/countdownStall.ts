/** How long a frozen pre-match countdown may sit before we surface a retry path. */
export const COUNTDOWN_STALL_MS = 12_000;

/**
 * Detect a pre-match countdown that never advances after the room reports connected,
 * so the UI can show status + retry instead of hanging on "3".
 */
export function shouldFlagCountdownStall(options: {
    phase: string;
    connected: boolean;
    ticksUnchangedForMs: number;
    stallAfterMs?: number;
}): boolean {
    if (options.phase !== 'countdown' || !options.connected) return false;
    return options.ticksUnchangedForMs >= (options.stallAfterMs ?? COUNTDOWN_STALL_MS);
}
