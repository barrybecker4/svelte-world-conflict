import type { StandardMessage } from 'multiplayer-framework/shared';
import type { GameWebSocketClient, SingularityGameActionMessage, SingularityGameSnapshotMessage } from '$lib/client/websocket/GameWebSocketClient';
import type { GameStateData, PlayerRecord } from '$lib/game/types';
import {
    extractRecordFromMessage,
    extractRecordFromUnknown,
    type GameEndRecord
} from '$lib/composables/gameConnectionTickPolling';
import type { SingularitySyncClient } from '$lib/client/sync/SingularitySyncClient';
import { processActionPresentation } from '$lib/client/sync/processActionPresentation';
import { logger } from 'multiplayer-framework/shared';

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

        // Ignore legacy gameUpdate for ACTIVE games when action-sync is active (ADR 0009)
        const rawData = data as { status?: string };
        if (rawData.status === 'ACTIVE') {
            logger.debug('[gameConnectionHandlers] Ignoring legacy gameUpdate for ACTIVE game');
            return;
        }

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

export type ActionSyncStateCallback = (
    gameStateData: GameStateData,
    seq: number
) => void;

/**
 * Register `gameAction` and `gameSnapshot` handlers for action-sync protocol (ADR 0009).
 * Works alongside the legacy `registerGameUpdateHandler` during the transition period.
 */
export function registerActionSyncHandlers(
    client: GameWebSocketClient,
    syncClient: SingularitySyncClient,
    onStateChange: ActionSyncStateCallback,
    onGap: () => void | Promise<void>
): void {
    client.on('gameAction', async (msg: SingularityGameActionMessage) => {
        const result = syncClient.applyAction(msg.seq, msg.action, msg.lastUpdateAt);
        processActionPresentation(msg.action);

        const state = syncClient.getSnapshot().state;
        if (state && (result === 'ok' || result === 'duplicate')) {
            onStateChange(state, msg.seq);
        }

        if (result === 'gap' || result === 'no_state') {
            await onGap();
        }
    });

    client.on('gameSnapshot', (msg: SingularityGameSnapshotMessage) => {
        if (!msg.gameState) return;
        syncClient.applySnapshot(msg.gameState, msg.seq, msg.lastUpdateAt);
        const state = syncClient.getSnapshot().state;
        if (state) {
            onStateChange(state, msg.seq);
        }
    });
}
