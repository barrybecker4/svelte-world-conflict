/** How long a frozen pre-match countdown may sit before we surface a retry path. */
export const COUNTDOWN_STALL_MS = 12_000;

/**
 * Host-driven rooms can show countdown "3" from the HTTP bootstrap while the
 * Durable Object never advances ticks. Detect that hang so the UI can show status + retry.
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
