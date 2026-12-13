/** Best-effort Screen Wake Lock so phones do not sleep mid-match (pings keep flowing). */
export function acquireWakeLock(): () => void {
    if (typeof navigator === 'undefined' || typeof document === 'undefined' || !('wakeLock' in navigator)) {
        return () => {};
    }

    let released = false;
    let sentinel: WakeLockSentinel | null = null;

    const request = async () => {
        if (released || document.hidden) return;
        try {
            sentinel = await navigator.wakeLock.request('screen');
            sentinel.addEventListener('release', () => {
                sentinel = null;
            });
        } catch {
            // Permission / battery / unsupported — ignore.
        }
    };

    const onVisibility = () => {
        if (!document.hidden) void request();
    };

    void request();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
        released = true;
        document.removeEventListener('visibilitychange', onVisibility);
        void sentinel?.release();
        sentinel = null;
    };
}
