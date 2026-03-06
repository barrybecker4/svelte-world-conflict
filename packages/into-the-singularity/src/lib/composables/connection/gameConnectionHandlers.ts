import type { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
import type { GameStateData } from '$lib/game/types';
import {
    extractRecordFromMessage,
    extractRecordFromUnknown,
    type GameEndRecord
} from '$lib/composables/gameConnectionTickPolling';

export type GameUpdateCallback = (
    gameStateData: GameStateData,
    gameRecord?: GameEndRecord
) => void;

export type GameEndCallback = (record: GameEndRecord) => void;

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
    client.onGameUpdate((data: GameStateData, message?: GameEndRecord) => {
        if (!data) return;

        const record = extractRecordFromMessage(message);
        onGameUpdate(data, record);
        if (record?.status !== 'COMPLETED') return;
        stopPolling();
    });
}
