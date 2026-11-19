/**
 * Defers post-movement presentation (player events, credit display) until movement animations finish.
 */
import { writable, get } from 'svelte/store';
import type { PlayerEventType } from '#lib/game/entities/gameTypes.js';
import type { PlayerEventPayload } from '#lib/game/utils/playerEventFactory.js';
import { isAnyPlayerAnimating, isPlayerAnimating } from './movementAnimationStore';
import { addEvent } from './playerEventStore';
import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';

const ANIMATION_CHECK_INTERVAL_MS = 100;
const MAX_ANIMATION_WAIT_MS = 15000;

const IMMEDIATE_EVENT_TYPES = new Set<PlayerEventType>(['roll-dice', 'roll-doubles', 'hyperwarp-pass']);

interface PendingPlayerEvent {
    event: PlayerEventPayload;
    queuedAt: number;
}

let pendingPlayerEvents: PendingPlayerEvent[] = [];
let displayCreditsInitialized = false;
let animationCheckInterval: ReturnType<typeof setInterval> | null = null;
let lastKnownCredits: Record<number, number> = {};
let lastKnownPlayers: Array<{ slotIndex: number }> = [];

export const displayCreditsStore = writable<Record<number, number>>({});

function shouldDeferEventForMovement(eventType: PlayerEventType, hasMovementReplays: boolean): boolean {
    return hasMovementReplays && !IMMEDIATE_EVENT_TYPES.has(eventType);
}

function playEventSound(eventType: PlayerEventType): void {
    if (eventType === 'complete-set') {
        audioSystem.playSound(SOUNDS.SET_COMPLETED).catch(() => {});
    }
}

function applyCurrentCreditsToDisplay(): void {
    const next: Record<number, number> = { ...get(displayCreditsStore) };
    for (const player of lastKnownPlayers) {
        next[player.slotIndex] = lastKnownCredits[player.slotIndex] ?? 0;
    }
    displayCreditsStore.set(next);
}

function flushPendingPlayerEvents(): void {
    if (pendingPlayerEvents.length === 0) return;

    const now = Date.now();
    const stillPending: PendingPlayerEvent[] = [];

    for (const pending of pendingPlayerEvents) {
        const waitTime = now - pending.queuedAt;
        if (waitTime >= MAX_ANIMATION_WAIT_MS) {
            addEvent(pending.event);
            playEventSound(pending.event.eventType);
            continue;
        }

        if (!isPlayerAnimating(pending.event.playerSlotIndex) && !isAnyPlayerAnimating()) {
            addEvent(pending.event);
            playEventSound(pending.event.eventType);
        } else {
            stillPending.push(pending);
        }
    }

    pendingPlayerEvents = stillPending;

    if (pendingPlayerEvents.length === 0 && !isAnyPlayerAnimating()) {
        applyCurrentCreditsToDisplay();
    }
}

function startAnimationCheckInterval(): void {
    if (animationCheckInterval) return;

    animationCheckInterval = setInterval(() => {
        flushPendingPlayerEvents();
        if (pendingPlayerEvents.length === 0 && !isAnyPlayerAnimating() && animationCheckInterval) {
            clearInterval(animationCheckInterval);
            animationCheckInterval = null;
        }
    }, ANIMATION_CHECK_INTERVAL_MS);
}

export function queueDeferredPlayerEvent(event: PlayerEventPayload): void {
    pendingPlayerEvents = [...pendingPlayerEvents, { event, queuedAt: Date.now() }];
    startAnimationCheckInterval();
}

export function shouldDeferPlayerEvent(eventType: PlayerEventType, hasMovementReplays: boolean): boolean {
    return shouldDeferEventForMovement(eventType, hasMovementReplays);
}

export function getDisplayCredits(slotIndex: number, fallback = 0): number {
    return get(displayCreditsStore)[slotIndex] ?? fallback;
}

export function syncDisplayCredits(
    currentCredits: Record<number, number>,
    players: Array<{ slotIndex: number }>
): void {
    lastKnownCredits = currentCredits;
    lastKnownPlayers = players;

    if (!displayCreditsInitialized) {
        const initial: Record<number, number> = {};
        for (const player of players) {
            initial[player.slotIndex] = currentCredits[player.slotIndex] ?? 0;
        }
        displayCreditsStore.set(initial);
        displayCreditsInitialized = true;
        return;
    }

    if (!isAnyPlayerAnimating() && pendingPlayerEvents.length === 0) {
        applyCurrentCreditsToDisplay();
        return;
    }

    const currentDisplay = get(displayCreditsStore);
    const next = { ...currentDisplay };
    for (const player of players) {
        const slotIndex = player.slotIndex;
        const newCredits = currentCredits[slotIndex] ?? 0;
        const shownCredits = currentDisplay[slotIndex];

        if (shownCredits === undefined) {
            next[slotIndex] = newCredits;
        } else if (newCredits === shownCredits) {
            next[slotIndex] = newCredits;
        }
    }
    displayCreditsStore.set(next);
    startAnimationCheckInterval();
}

export function resetDeferredPresentation(): void {
    pendingPlayerEvents = [];
    displayCreditsStore.set({});
    displayCreditsInitialized = false;
    lastKnownCredits = {};
    lastKnownPlayers = [];
    if (animationCheckInterval) {
        clearInterval(animationCheckInterval);
        animationCheckInterval = null;
    }
}
