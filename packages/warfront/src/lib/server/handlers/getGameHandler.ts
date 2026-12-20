import type { GameStorage } from '#lib/server/storage/GameStorage.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { WarfrontPlayMode } from '#lib/game/playMode.js';

export type GetGamePayload =
    | {
          status: 'PENDING';
          gameId: string;
          roomCode?: string;
          players: GameRecord['players'];
          pendingConfiguration: GameRecord['pendingConfiguration'];
          createdAt: number;
          rematchArrivedSlots?: number[];
      }
    | {
          status: GameRecord['status'];
          gameId: string;
          gameState: GameRecord['gameState'];
          playMode: WarfrontPlayMode;
          rematchGameId?: string;
      };

export type GetGameResult =
    | { kind: 'not_found' }
    | { kind: 'ok'; payload: GetGamePayload };

export async function getGamePayload(
    gameId: string,
    gameStorage: GameStorage
): Promise<GetGameResult> {
    let gameRecord = await gameStorage.loadGame(gameId);

    if (!gameRecord) {
        return { kind: 'not_found' };
    }

    if (gameRecord.status === 'PENDING') {
        return {
            kind: 'ok',
            payload: {
                status: 'PENDING',
                gameId: gameRecord.gameId,
                roomCode: gameRecord.roomCode,
                players: gameRecord.players,
                pendingConfiguration: gameRecord.pendingConfiguration,
                createdAt: gameRecord.createdAt,
                rematchArrivedSlots: gameRecord.rematchArrivedSlots
            }
        };
    }

    // Finished matches must not prefer the room snapshot — rematchGameId lives on the
    // Pages/KV record (often COMPLETED) while the room may still be ACTIVE+finished.
    const phase = gameRecord.gameState?.phase;
    const isFinished = gameRecord.status === 'COMPLETED' || phase === 'finished';
    if (gameRecord.status === 'ACTIVE' && gameRecord.playMode !== 'local' && !isFinished) {
        await gameStorage.ensureRoomStarted(gameId);
        const refreshed = await gameStorage.loadGame(gameId, { preferRoom: true });
        if (refreshed?.gameState) {
            gameRecord = refreshed;
        }
    }

    return {
        kind: 'ok',
        payload: {
            status: gameRecord.status,
            gameId: gameRecord.gameId,
            gameState: gameRecord.gameState,
            playMode: gameRecord.playMode ?? 'room',
            rematchGameId: gameRecord.rematchGameId
        }
    };
}

/** KV-only rematch link. Must not wake the room after the match ends. */
export async function getRematchLink(
    gameId: string,
    gameStorage: Pick<GameStorage, 'loadGame'>
): Promise<{ kind: 'not_found' } | { kind: 'ok'; rematchGameId?: string }> {
    const gameRecord = await gameStorage.loadGame(gameId, { preferKv: true });
    if (!gameRecord) {
        return { kind: 'not_found' };
    }
    return { kind: 'ok', rematchGameId: gameRecord.rematchGameId };
}
