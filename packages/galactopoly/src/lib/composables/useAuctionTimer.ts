import { logger } from 'multiplayer-framework/shared';
import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { AuctionManager } from '#lib/game/mechanics/AuctionManager.js';
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';

const WARNING_THRESHOLD = 10; // Seconds before expiration to play warning sound

/**
 * Check if auction has expired
 */
export function checkAuctionExpired(gameState: GalactopolyGameStateData): boolean {
    const state = GalactopolyGameState.fromJSON(gameState);
    return AuctionManager.checkAuctionExpired(state);
}

/**
 * Get time remaining in milliseconds
 */
export function getTimeRemaining(gameState: GalactopolyGameStateData): number {
    const state = GalactopolyGameState.fromJSON(gameState);
    return AuctionManager.getTimeRemaining(state);
}

/**
 * Update timer display value from milliseconds to seconds
 */
export function updateTimerDisplay(timeRemainingMs: number): number {
    return Math.max(0, Math.ceil(timeRemainingMs / 1000));
}

/**
 * Play warning sound for final seconds
 */
export async function playWarningSound(
    timeRemainingSeconds: number,
    lastSoundSecond: { value: number | null },
    isPlayingSound: { value: boolean }
): Promise<void> {
    if (timeRemainingSeconds > 0 && timeRemainingSeconds <= WARNING_THRESHOLD) {
        if (lastSoundSecond.value !== timeRemainingSeconds && !isPlayingSound.value) {
            lastSoundSecond.value = timeRemainingSeconds;
            isPlayingSound.value = true;
            try {
                await audioSystem.playSound(SOUNDS.ALMOST_OUT_OF_TIME);
            } catch (err) {
                logger.warn('Failed to play warning sound:', err);
            } finally {
                isPlayingSound.value = false;
            }
        }
    } else if (timeRemainingSeconds > WARNING_THRESHOLD) {
        lastSoundSecond.value = null;
        isPlayingSound.value = false;
    }
}

/**
 * Whether to resume the local countdown after a premature expiry.
 * True only when the auction is still active on the server (e.g. a bid extended the timer).
 */
export function shouldResumeAuctionAfterLocalExpiry(
    gameState: GalactopolyGameStateData,
    hasCalledEndAuction: boolean,
    hasLastBidTime: boolean,
    hasActiveAuction: boolean
): boolean {
    if (!hasCalledEndAuction || !hasLastBidTime || !hasActiveAuction) {
        return false;
    }
    return !checkAuctionExpired(gameState);
}

/**
 * Handle auction expiration - play sound and end auction
 */
export async function handleAuctionExpiration(onEndAuction?: () => Promise<void>): Promise<void> {
    // Play out of time sound
    try {
        await audioSystem.playSound(SOUNDS.OUT_OF_TIME);
    } catch (err) {
        logger.warn('Failed to play out of time sound:', err);
    }

    // End the auction
    if (onEndAuction) {
        try {
            await onEndAuction();
        } catch (err) {
            logger.warn('Failed to end auction:', err);
        }
    }
}
