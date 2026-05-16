export type DmPhase = 'idle' | 'queued' | 'preparing' | 'writing' | 'error';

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
