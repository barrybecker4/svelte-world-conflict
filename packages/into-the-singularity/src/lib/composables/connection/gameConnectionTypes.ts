import type { GameStateData, PlayerRecord } from '#lib/game/types.js';

export interface GameEndRecord {
    status?: string;
    winnerCompanyId?: string;
    winnerCompanyName?: string;
    endReason?: string;
}

export type GameSyncMeta = { lastUpdateAt?: number; players?: PlayerRecord[] };

export type GameUpdateCallback = (
    gameStateData: GameStateData,
    gameRecord?: GameEndRecord,
    syncMeta?: GameSyncMeta
) => void;

export type GameEndCallback = (record: GameEndRecord) => void;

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
    return extractRecordFromMessage(message as GameEndRecord);
}

/** Payload on `onGameUpdate` includes optional sync metadata alongside end fields. */
export type GameUpdateSocketMessage = GameEndRecord & { lastUpdateAt?: number; players?: PlayerRecord[] };

export async function fetchGameStateForResync(gameId: string): Promise<{
    gameState?: GameStateData;
    actionSeq?: number;
} | null> {
    try {
        const response = await fetch(`/api/game/${gameId}/state`);
        if (!response.ok) return null;
        const json = (await response.json()) as { gameState?: GameStateData; actionSeq?: number };
        if (!json.gameState) return null;
        return json;
    } catch {
        return null;
    }
}
