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

    const handleFocusChange = (): void => {
        if (document.hidden) return;
        if (document.hasFocus()) {
            clearBlurTimeout();
            callbacks.onFocused();
            return;
        }

        clearBlurTimeout();
        blurTimeoutId = setTimeout(() => {
            blurTimeoutId = null;
            if (document.hidden) return;
            if (document.hasFocus()) return;
            callbacks.onIdleBlur();
        }, callbacks.idleDelayMilliseconds);
    };

    window.addEventListener('focus', handleFocusChange);
    window.addEventListener('blur', handleFocusChange);

    return () => {
        clearBlurTimeout();
        window.removeEventListener('focus', handleFocusChange);
        window.removeEventListener('blur', handleFocusChange);
    };
}
