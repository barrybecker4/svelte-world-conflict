/**
 * Best-effort Screen Wake Lock so phone screens stay on during live matches.
 * Unsupported browsers / denied permission are no-ops.
 */
export type WakeLockSentinelLike = {
    released: boolean;
    release: () => Promise<void>;
    addEventListener: (type: 'release', listener: () => void) => void;
};

type WakeLockNavigator = Navigator & {
    wakeLock?: {
        request: (type: 'screen') => Promise<WakeLockSentinelLike>;
    };
};

export type ScreenWakeLockController = {
    /** Request (or re-request) the lock while the match should stay awake. */
    enable: () => Promise<void>;
    /** Drop the lock and stop re-acquiring on visibility. */
    disable: () => Promise<void>;
    /** Whether enable() was called and not yet disabled (lock may still be released by the OS). */
    isEnabled: () => boolean;
};

function getWakeLockApi(): WakeLockNavigator['wakeLock'] | undefined {
    if (typeof navigator === 'undefined') return undefined;
    return (navigator as WakeLockNavigator).wakeLock;
}

/**
 * Create a wake-lock helper. Call `enable` when a match is live and `disable` on leave/finish.
 * Re-acquires automatically on `visibilitychange` when the tab becomes visible again.
 */
export function createScreenWakeLock(): ScreenWakeLockController {
    let enabled = false;
    let sentinel: WakeLockSentinelLike | null = null;
    let visibilityHandler: (() => void) | null = null;

    async function acquire(): Promise<void> {
        if (!enabled) return;
        const api = getWakeLockApi();
        if (!api) return;
        if (typeof document !== 'undefined' && document.hidden) return;
        if (sentinel && !sentinel.released) return;

        try {
            const next = await api.request('screen');
            sentinel = next;
            next.addEventListener('release', () => {
                if (sentinel === next) sentinel = null;
            });
        } catch {
            // Permission denied, battery saver, or transient failure — ignore.
        }
    }

    function ensureVisibilityHook(): void {
        if (typeof document === 'undefined' || visibilityHandler) return;
        visibilityHandler = () => {
            if (!document.hidden && enabled) {
                void acquire();
            }
        };
        document.addEventListener('visibilitychange', visibilityHandler);
    }

    function removeVisibilityHook(): void {
        if (!visibilityHandler || typeof document === 'undefined') return;
        document.removeEventListener('visibilitychange', visibilityHandler);
        visibilityHandler = null;
    }

    return {
        async enable() {
            enabled = true;
            ensureVisibilityHook();
            await acquire();
        },
        async disable() {
            enabled = false;
            removeVisibilityHook();
            const current = sentinel;
            sentinel = null;
            if (current && !current.released) {
                try {
                    await current.release();
                } catch {
                    // Already released.
                }
            }
        },
        isEnabled() {
            return enabled;
        }
    };
}
