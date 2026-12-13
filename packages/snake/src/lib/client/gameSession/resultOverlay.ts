/**
 * Sticky dismiss for the match-result dialog so Close stays closed while
 * phase remains `finished` (reconnect / late snapshots must not reopen it).
 */
export type ResultOverlayController = {
    dismissed: boolean;
    /** Clear any pending show timer and mark the overlay dismissed. */
    dismiss: (clearTimer: () => void) => void;
    /** Whether a finished-state show/schedule should run. */
    shouldShow: () => boolean;
    /** Reset when a new match finish should be allowed to show again. */
    resetForNewFinish: () => void;
};

export function createResultOverlayController(): ResultOverlayController {
    let dismissed = false;

    return {
        get dismissed() {
            return dismissed;
        },
        dismiss(clearTimer) {
            clearTimer();
            dismissed = true;
        },
        shouldShow() {
            return !dismissed;
        },
        resetForNewFinish() {
            dismissed = false;
        }
    };
}
