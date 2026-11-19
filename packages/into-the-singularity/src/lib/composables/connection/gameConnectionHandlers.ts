import type { StandardMessage } from 'multiplayer-framework/shared';
import type {
    GameWebSocketClient,
    SingularityGameActionMessage,
    SingularityGameSnapshotMessage
} from '#lib/client/websocket/GameWebSocketClient.js';
import type { GameStateData } from '#lib/game/types.js';
import type { SingularitySyncClient } from '#lib/client/sync/SingularitySyncClient.js';
import { processActionPresentation } from '#lib/client/sync/processActionPresentation.js';
import { logger } from 'multiplayer-framework/shared';
import {
    extractRecordFromMessage,
    extractRecordFromUnknown,
    type GameEndRecord,
    type GameUpdateCallback,
    type GameEndCallback,
    type GameUpdateSocketMessage
} from '#lib/composables/connection/gameConnectionTypes.js';

export type {
    GameUpdateCallback,
    GameEndCallback,
    GameEndRecord,
    GameSyncMeta
} from '#lib/composables/connection/gameConnectionTypes.js';

export type ActionSyncStateCallback = (gameStateData: GameStateData, seq: number) => void;

export function registerGameEndHandler(client: GameWebSocketClient, onGameEnd: GameEndCallback | undefined): void {
    client.onGameEnded((payload: unknown) => {
        const record = extractRecordFromUnknown(payload);
        if (!record) return;
        onGameEnd?.(record);
    });
}

export function registerGameUpdateHandler(client: GameWebSocketClient, onGameUpdate: GameUpdateCallback): void {
    client.onGameUpdate((data: GameStateData, message?: StandardMessage<GameStateData>) => {
        if (!data) return;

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
    });
}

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
