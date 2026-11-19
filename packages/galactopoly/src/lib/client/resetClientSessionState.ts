/**
 * Reset module-level client session state when leaving a game or loading a new one.
 * Without this, movement queues / banners from the previous game bleed into the next.
 */
import { clearAllMovementAnimations } from '#lib/client/stores/movementAnimationStore.js';
import {
    completeOtherPlayerTurnBanner,
    clearOtherPlayerTurnBannerTracking
} from '#lib/client/stores/turnBannerStore.js';
import { resetPresentationTracking } from '#lib/client/sync/processActionPresentation.js';

export function resetClientSessionState(): void {
    // Resolve any banner waiter first so in-flight startAnimation chains can exit
    completeOtherPlayerTurnBanner();
    clearOtherPlayerTurnBannerTracking();
    clearAllMovementAnimations();
    resetPresentationTracking();
}
