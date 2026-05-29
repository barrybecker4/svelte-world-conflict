import type { StandardMessage } from 'multiplayer-framework/shared';
import type { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
import type { GameStateData, PlayerRecord } from '$lib/game/types';
import {
    extractRecordFromMessage,
    extractRecordFromUnknown,
    type GameEndRecord
} from '$lib/composables/gameConnectionTickPolling';

export type GameSyncMeta = { lastUpdateAt?: number; players?: PlayerRecord[] };

export type GameUpdateCallback = (
    gameStateData: GameStateData,
    gameRecord?: GameEndRecord,
    syncMeta?: GameSyncMeta
) => void;

export type GameEndCallback = (record: GameEndRecord) => void;

/** Payload on `onGameUpdate` includes optional sync metadata alongside end fields. */
export type GameUpdateSocketMessage = GameEndRecord & { lastUpdateAt?: number; players?: PlayerRecord[] };

export function registerGameEndHandler(
    client: GameWebSocketClient,
    onGameEnd: GameEndCallback | undefined,
    stopPolling: () => void
): void {
    client.onGameEnded((payload: unknown) => {
        const record = extractRecordFromUnknown(payload);
        if (!record) return;
        onGameEnd?.(record);
        if (record.status !== 'COMPLETED') return;
        stopPolling();
    });
}

export function registerGameUpdateHandler(
    client: GameWebSocketClient,
    onGameUpdate: GameUpdateCallback,
    stopPolling: () => void
): void {
    client.onGameUpdate((data: GameStateData, message?: StandardMessage<GameStateData>) => {
        if (!data) return;

        const socketMessage = message as GameUpdateSocketMessage | undefined;
        const record = extractRecordFromMessage(socketMessage);
        const lastUpdateAt = socketMessage?.lastUpdateAt;
        const players = socketMessage?.players;
        const syncMeta =
            lastUpdateAt !== undefined || players?.length
                ? {
                      ...(lastUpdateAt !== undefined ? { lastUpdateAt } : {}),
                      ...(players?.length ? { players } : {})
                  }
                : undefined;
        onGameUpdate(data, record, syncMeta);
        if (record?.status !== 'COMPLETED') return;
        stopPolling();
    });
}
