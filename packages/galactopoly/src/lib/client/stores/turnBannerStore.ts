/**
 * Other-player turn banners shown before AI/remote movement animations.
 * Local "your turn to roll" stays in GalactopolyGame; this covers everyone else.
 */
import { writable } from 'svelte/store';
import type { TokenType } from '#lib/game/entities/gameTypes.js';

export type TurnBannerPlayer = {
    name: string;
    slotIndex: number;
    color: string;
    token: TokenType;
};

export const otherPlayerTurnBanner = writable<TurnBannerPlayer | null>(null);

let lastBannerSlot: number | null = null;
let onCompleteResolve: (() => void) | null = null;
let getPlayerBySlot: ((slot: number) => TurnBannerPlayer | null) | null = null;
let getLocalPlayerSlot: (() => number) | null = null;

export function configureTurnBanners(options: {
    getPlayerBySlot: (slot: number) => TurnBannerPlayer | null;
    getLocalPlayerSlot: () => number;
}): void {
    getPlayerBySlot = options.getPlayerBySlot;
    getLocalPlayerSlot = options.getLocalPlayerSlot;
}

/** Reset dedupe only — never abort an in-flight banner (that hangs the movement queue). */
export function clearOtherPlayerTurnBannerTracking(): void {
    lastBannerSlot = null;
}

/**
 * Dismiss the banner and resolve any waiter. Always safe to call from UI onComplete
 * or when tearing down (must not drop onCompleteResolve without invoking it).
 */
export function completeOtherPlayerTurnBanner(): void {
    otherPlayerTurnBanner.set(null);
    const resolve = onCompleteResolve;
    onCompleteResolve = null;
    resolve?.();
}

/** Test helper: drop callbacks so animation tests do not hang on banners. */
export function resetTurnBannerStoreForTests(): void {
    completeOtherPlayerTurnBanner();
    lastBannerSlot = null;
    getPlayerBySlot = null;
    getLocalPlayerSlot = null;
}

/**
 * Show "{name} is taking their turn" before another player's move.
 * No-ops for the local player, missing players, or consecutive moves by the same slot.
 */
export async function showOtherPlayerTurnBanner(playerSlotIndex: number): Promise<void> {
    if (getLocalPlayerSlot?.() === playerSlotIndex) {
        return;
    }
    if (lastBannerSlot === playerSlotIndex) {
        return;
    }

    const player = getPlayerBySlot?.(playerSlotIndex) ?? null;
    if (!player) {
        return;
    }

    // If a prior banner is still waiting, finish it so the movement queue cannot hang
    if (onCompleteResolve) {
        completeOtherPlayerTurnBanner();
    }

    lastBannerSlot = playerSlotIndex;

    return new Promise(resolve => {
        onCompleteResolve = resolve;
        otherPlayerTurnBanner.set(player);
    });
}

/** Test helper */
export function getLastOtherPlayerBannerSlot(): number | null {
    return lastBannerSlot;
}

/** Test helper */
export function isOtherPlayerTurnBannerPending(): boolean {
    return onCompleteResolve !== null;
}
