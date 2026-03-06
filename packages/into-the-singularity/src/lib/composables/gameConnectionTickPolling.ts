import type { GameStateData } from '$lib/game/types';

export const TICK_POLL_MS = 1000;
export const IDLE_SLOW_POLL_MS = 10_000;
export const IDLE_DELAY_MS = 2 * 60 * 1000;

export interface TickResult {
    gameState?: GameStateData;
    status?: string;
    winnerCompanyId?: string;
    winnerCompanyName?: string;
    endReason?: string;
}

export interface GameEndRecord {
    status?: string;
    winnerCompanyId?: string;
    winnerCompanyName?: string;
    endReason?: string;
}

export async function fetchTickPayload(gameId: string): Promise<TickResult | null> {
    try {
        const response = await fetch(`/api/game/${gameId}/tick`, { method: 'POST' });
        if (!response.ok) return null;
        return (await response.json()) as TickResult;
    } catch {
        return null;
    }
}

function hasAnyGameEndField(result: TickResult): boolean {
    return (
        result.status != null ||
        result.winnerCompanyId != null ||
        result.winnerCompanyName != null ||
        result.endReason != null
    );
}

export function extractRecordFromTickResult(result: TickResult): GameEndRecord | undefined {
    if (!hasAnyGameEndField(result)) return undefined;
    return {
        status: result.status,
        winnerCompanyId: result.winnerCompanyId,
        winnerCompanyName: result.winnerCompanyName,
        endReason: result.endReason
    };
}

export function extractRecordFromMessage(
    message: GameEndRecord | null | undefined
): GameEndRecord | undefined {
    if (!message) return undefined;
    const hasAny =
        message.status != null ||
        message.winnerCompanyId != null ||
        message.winnerCompanyName != null ||
        message.endReason != null;
    if (!hasAny) return undefined;
    return {
        status: message.status,
        winnerCompanyId: message.winnerCompanyId,
        winnerCompanyName: message.winnerCompanyName,
        endReason: message.endReason
    };
}

export function extractRecordFromUnknown(
    message: unknown
): GameEndRecord | undefined {
    if (!message || typeof message !== 'object') return undefined;

    const typedMessage = message as GameEndRecord;
    return extractRecordFromMessage(typedMessage);
}

export function isDocumentVisible(): boolean {
    if (typeof document === 'undefined') return false;
    return !document.hidden;
}

export function getTickIntervalFromFocus(): number {
    if (typeof document === 'undefined') return TICK_POLL_MS;
    return document.hasFocus() ? TICK_POLL_MS : IDLE_SLOW_POLL_MS;
}

export type GameUpdateCallback = (
    gameStateData: GameStateData,
    gameRecord?: GameEndRecord
) => void;

export function buildTickCallback(
    gameId: string,
    onGameUpdate: GameUpdateCallback,
    stopPolling: () => void
): () => Promise<void> {
    return async () => {
        if (!isDocumentVisible()) return;
        const result = await fetchTickPayload(gameId);
        if (!result) return;
        if (result.status === 'COMPLETED') stopPolling();
        if (!result.gameState) return;
        const record = extractRecordFromTickResult(result);
        onGameUpdate(result.gameState, record);
    };
}
