export type DmPhase = 'idle' | 'queued' | 'preparing' | 'writing' | 'committing' | 'error';

export function dmPhaseLabel(phase: DmPhase, error?: string | null): string | null {
    switch (phase) {
        case 'queued':
            return 'Queued for DM…';
        case 'preparing':
            return 'Calling DM…';
        case 'writing':
            return 'DM is writing…';
        case 'error':
            return error ? `DM error: ${error}` : 'DM turn failed';
        default:
            return null;
    }
}

/**
 * Tooltip text describing the live connection state for the play view header:
 * - Fully connected to DM session: "DM session"
 * - Connected to game sync but not the DM session: "Game sync only (no DM session)"
 * - Disconnected entirely: "Disconnected"
 */
export function connectionHint(connected: boolean, sessionConnected: boolean): string {
    if (!connected) return 'Disconnected';
    return sessionConnected ? 'DM session' : 'Game sync only (no DM session)';
}
