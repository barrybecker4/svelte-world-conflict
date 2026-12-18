import type { WarningId } from '#lib/core/coop/types.js';

/** Local UI focus for the warning cinema (not game state — not synced over the wire). */
export const warningUi = $state({
    focusedId: null as WarningId | null,
    /** Epoch whose auto-popup the player already dismissed. */
    dismissedAutoEpoch: -1
});

export function openWarning(id: WarningId): void {
    warningUi.focusedId = id;
}

export function dismissWarning(epoch: number): void {
    warningUi.focusedId = null;
    warningUi.dismissedAutoEpoch = epoch;
}

export function clearWarningFocus(): void {
    warningUi.focusedId = null;
}
