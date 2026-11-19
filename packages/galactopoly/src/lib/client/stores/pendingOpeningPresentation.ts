/**
 * Holds opening-turn presentation across create/start → game page navigation.
 * AI-first turns finish on the server before the board mounts, so presentation
 * must survive until the board's first hydrate.
 *
 * Sources (in priority order for take):
 * 1. In-memory stash from create/start/join HTTP
 * 2. sessionStorage backup (survives remounts / LoadingState teardown)
 * 3. GET /game openingPresentation (re-stashed by useGameLoad before hydrate)
 *
 * After take(), the gameId is marked consumed so remounts do not re-animate.
 */
import type { GalactopolyActionPresentation } from '#lib/game/actions/types.js';

const STORAGE_PREFIX = 'galactopoly-opening-presentation:';
const CONSUMED_PREFIX = 'galactopoly-opening-consumed:';

let pending: { gameId: string; presentation: GalactopolyActionPresentation } | null = null;
/** Same-process guard; sessionStorage mirrors for remounts when available. */
const consumedGameIds = new Set<string>();

function hasPresentationContent(presentation: GalactopolyActionPresentation): boolean {
    return (
        (presentation.movementReplays?.length ?? 0) > 0 || (presentation.playerEvents?.length ?? 0) > 0
    );
}

function presentationKey(gameId: string): string {
    return `${STORAGE_PREFIX}${gameId}`;
}

function consumedKey(gameId: string): string {
    return `${CONSUMED_PREFIX}${gameId}`;
}

function isConsumed(gameId: string): boolean {
    if (consumedGameIds.has(gameId)) return true;
    if (typeof sessionStorage === 'undefined') return false;
    try {
        return sessionStorage.getItem(consumedKey(gameId)) === '1';
    } catch {
        return false;
    }
}

function markConsumed(gameId: string): void {
    consumedGameIds.add(gameId);
    if (typeof sessionStorage === 'undefined') return;
    try {
        sessionStorage.setItem(consumedKey(gameId), '1');
    } catch {
        // ignore
    }
}

function writeSession(gameId: string, presentation: GalactopolyActionPresentation): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
        sessionStorage.setItem(presentationKey(gameId), JSON.stringify(presentation));
    } catch {
        // Quota / private mode — memory stash still works for same-tick navigation
    }
}

function readSession(gameId: string): GalactopolyActionPresentation | null {
    if (typeof sessionStorage === 'undefined') return null;
    try {
        const raw = sessionStorage.getItem(presentationKey(gameId));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as GalactopolyActionPresentation;
        return hasPresentationContent(parsed) ? parsed : null;
    } catch {
        return null;
    }
}

function clearSession(gameId: string): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
        sessionStorage.removeItem(presentationKey(gameId));
    } catch {
        // ignore
    }
}

export function stashOpeningPresentation(
    gameId: string,
    presentation: GalactopolyActionPresentation | undefined | null
): void {
    if (!gameId || !presentation) return;
    if (isConsumed(gameId)) return;
    if (!hasPresentationContent(presentation)) return;
    pending = { gameId, presentation };
    writeSession(gameId, presentation);
}

export function takeOpeningPresentation(gameId: string): GalactopolyActionPresentation | null {
    if (isConsumed(gameId)) {
        pending = pending?.gameId === gameId ? null : pending;
        clearSession(gameId);
        return null;
    }

    if (pending?.gameId === gameId) {
        const presentation = pending.presentation;
        pending = null;
        clearSession(gameId);
        markConsumed(gameId);
        return presentation;
    }

    const fromSession = readSession(gameId);
    if (fromSession) {
        clearSession(gameId);
        markConsumed(gameId);
        return fromSession;
    }

    return null;
}

/** Test helper */
export function clearOpeningPresentation(): void {
    if (typeof sessionStorage !== 'undefined') {
        try {
            const keys: string[] = [];
            for (let i = 0; i < sessionStorage.length; i++) {
                const key = sessionStorage.key(i);
                if (
                    key &&
                    (key.startsWith(STORAGE_PREFIX) || key.startsWith(CONSUMED_PREFIX))
                ) {
                    keys.push(key);
                }
            }
            for (const key of keys) {
                sessionStorage.removeItem(key);
            }
        } catch {
            // ignore
        }
    }
    consumedGameIds.clear();
    pending = null;
}
