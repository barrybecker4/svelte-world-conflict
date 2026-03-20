interface VisibilityCallbacks {
    onVisible: () => void;
    onHidden: () => void;
}

interface FocusCallbacks {
    onFocused: () => void;
    onIdleBlur: () => void;
    idleDelayMilliseconds: number;
}

export function registerGameConnectionVisibilityHandler(
    callbacks: VisibilityCallbacks
): () => void {
    if (typeof document === 'undefined') return () => {};

    const handleVisibilityChange = (): void => {
        if (document.hidden) {
            callbacks.onHidden();
            return;
        }

        callbacks.onVisible();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
}

export function registerGameConnectionFocusHandler(
    callbacks: FocusCallbacks
): () => void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};

    let blurTimeoutId: ReturnType<typeof setTimeout> | null = null;

    function clearBlurTimeout(): void {
        if (blurTimeoutId == null) return;
        clearTimeout(blurTimeoutId);
        blurTimeoutId = null;
    }

    function handleFocusedWindow(): void {
        clearBlurTimeout();
        callbacks.onFocused();
    }

    function runIdleBlurCallbackWhenStillBlurred(): void {
        blurTimeoutId = null;
        if (document.hidden) return;
        if (document.hasFocus()) return;
        callbacks.onIdleBlur();
    }

    function scheduleIdleBlurCallback(): void {
        clearBlurTimeout();
        blurTimeoutId = setTimeout(runIdleBlurCallbackWhenStillBlurred, callbacks.idleDelayMilliseconds);
    }

    const handleFocusChange = (): void => {
        if (document.hidden) return;
        if (document.hasFocus()) {
            handleFocusedWindow();
            return;
        }
        scheduleIdleBlurCallback();
    };

    window.addEventListener('focus', handleFocusChange);
    window.addEventListener('blur', handleFocusChange);

    return () => {
        clearBlurTimeout();
        window.removeEventListener('focus', handleFocusChange);
        window.removeEventListener('blur', handleFocusChange);
    };
}
