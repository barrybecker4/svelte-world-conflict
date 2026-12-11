/** A disconnect must last this long before the label leaves "Live" / "Reconnecting". */
export const OFFLINE_GRACE_MS = 3000;

export type ConnectionLabel = 'connecting' | 'live' | 'reconnecting' | 'offline';

interface Timers {
    setTimeout: (fn: () => void, ms: number) => unknown;
    clearTimeout: (id: unknown) => void;
}

/**
 * Debounces raw socket up/down events into a stable label: "connecting" until the first open,
 * then "live", "reconnecting" through brief blips, and "offline" only after a sustained disconnect.
 */
export class ConnectionLabelTracker {
    private hasConnected = false;
    private offlineTimer: unknown = null;
    private label: ConnectionLabel = 'connecting';

    constructor(
        private readonly onChange: (label: ConnectionLabel) => void,
        private readonly graceMs = OFFLINE_GRACE_MS,
        private readonly timers: Timers = {
            setTimeout: (fn, ms) => setTimeout(fn, ms),
            clearTimeout: id => clearTimeout(id as ReturnType<typeof setTimeout>)
        }
    ) {}

    setConnected(connected: boolean): void {
        if (connected) {
            this.hasConnected = true;
            this.cancelOfflineTimer();
            this.set('live');
            return;
        }
        if (!this.hasConnected || this.offlineTimer !== null) return;
        this.set('reconnecting');
        this.offlineTimer = this.timers.setTimeout(() => {
            this.offlineTimer = null;
            this.set('offline');
        }, this.graceMs);
    }

    /** A room error is definitive: show "offline" without waiting. */
    setFailed(): void {
        this.cancelOfflineTimer();
        this.set('offline');
    }

    destroy(): void {
        this.cancelOfflineTimer();
    }

    private cancelOfflineTimer(): void {
        if (this.offlineTimer === null) return;
        this.timers.clearTimeout(this.offlineTimer);
        this.offlineTimer = null;
    }

    private set(label: ConnectionLabel): void {
        if (label === this.label) return;
        this.label = label;
        this.onChange(label);
    }
}
