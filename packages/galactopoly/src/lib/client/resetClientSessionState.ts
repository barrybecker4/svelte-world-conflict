/**
 * Reset module-level client session state when leaving a game or loading a new one.
 * Without this, movement queues / banners from the previous game bleed into the next.
 */
import { clearAllMovementAnimations } from '$lib/client/stores/movementAnimationStore';
import {
    completeOtherPlayerTurnBanner,
    clearOtherPlayerTurnBannerTracking
} from '$lib/client/stores/turnBannerStore';
import { resetPresentationTracking } from '$lib/client/sync/processActionPresentation';

export function resetClientSessionState(): void {
    // Resolve any banner waiter first so in-flight startAnimation chains can exit
    completeOtherPlayerTurnBanner();
    clearOtherPlayerTurnBannerTracking();
    clearAllMovementAnimations();
    resetPresentationTracking();
}
