import type { GameStateData } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';
import type { GameEndCallback, GameUpdateCallback } from '$lib/composables/connection/gameConnectionHandlers';

export const TICK_POLL_MS = 1000;
export const IDLE_SLOW_POLL_MS = 10_000;
export const IDLE_DELAY_MS = 2 * 60 * 1000;

export interface TickResult {
    gameState?: GameStateData;
    lastUpdateAt?: number;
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

export interface TickProcessingCallbacks {
    onGameUpdate: GameUpdateCallback;
    stopPolling: () => void;
    /** When the tick returns COMPLETED without a body, invokes the same path as WebSocket game end. */
    onGameEnd?: GameEndCallback;
}

export async function fetchTickPayload(gameId: string): Promise<TickResult | null> {
    try {
        const response = await fetch(`/api/game/${gameId}/tick`, { method: 'POST' });
        if (!response.ok) return null;
        return (await response.json()) as TickResult;
    } catch (error) {
        logger.warn('Failed to fetch tick payload:', error);
        return null;
    }
}

function hasAnyGameEndField(result: GameEndRecord): boolean {
    return (
        result.status != null ||
        result.winnerCompanyId != null ||
        result.winnerCompanyName != null ||
        result.endReason != null
    );
}

export function extractRecordFromMessage(message: GameEndRecord | null | undefined): GameEndRecord | undefined {
    if (!message) return undefined;
    if (!hasAnyGameEndField(message)) return undefined;
    return {
        status: message.status,
        winnerCompanyId: message.winnerCompanyId,
        winnerCompanyName: message.winnerCompanyName,
        endReason: message.endReason
    };
}

export function extractRecordFromUnknown(message: unknown): GameEndRecord | undefined {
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

export type { GameUpdateCallback };

export function processTickResult(result: TickResult, callbacks: TickProcessingCallbacks): void {
    const record = extractRecordFromMessage(result);
    if (result.status === 'COMPLETED') {
        callbacks.stopPolling();
        if (!result.gameState && record) {
            callbacks.onGameEnd?.(record);
        }
    }
    if (!result.gameState) return;
    callbacks.onGameUpdate(
        result.gameState,
        record,
        result.lastUpdateAt !== undefined ? { lastUpdateAt: result.lastUpdateAt } : undefined
    );
}

export async function runTickPoll(gameId: string, callbacks: TickProcessingCallbacks): Promise<void> {
    const result = await fetchTickPayload(gameId);
    if (!result) return;
    processTickResult(result, callbacks);
}

export function buildTickCallback(
    gameId: string,
    onGameUpdate: GameUpdateCallback,
    stopPolling: () => void,
    onGameEnd?: GameEndCallback
): () => Promise<void> {
    return async () => {
        if (!isDocumentVisible()) return;
        await runTickPoll(gameId, { onGameUpdate, stopPolling, onGameEnd });
    };
}
