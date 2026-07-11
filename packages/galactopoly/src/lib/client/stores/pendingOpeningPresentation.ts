/**
 * Holds opening-turn presentation across create/start → game page navigation.
 * AI-first turns finish on the server before the board mounts, so the HTTP
 * response must carry presentation and the board consumes it on first load.
 */
import type { GalactopolyActionPresentation } from '$lib/game/actions/types';

let pending: { gameId: string; presentation: GalactopolyActionPresentation } | null = null;

export function stashOpeningPresentation(
    gameId: string,
    presentation: GalactopolyActionPresentation | undefined | null
): void {
    if (!gameId || !presentation) return;
    const hasContent =
        (presentation.movementReplays?.length ?? 0) > 0 || (presentation.playerEvents?.length ?? 0) > 0;
    if (!hasContent) return;
    pending = { gameId, presentation };
}

export function takeOpeningPresentation(gameId: string): GalactopolyActionPresentation | null {
    if (!pending || pending.gameId !== gameId) return null;
    const presentation = pending.presentation;
    pending = null;
    return presentation;
}

/** Test helper */
export function clearOpeningPresentation(): void {
    pending = null;
}
