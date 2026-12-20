import type { GameStorage } from '#lib/server/storage/GameStorage.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { SplashPlayMode } from '#lib/game/playMode.js';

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
          playMode: SplashPlayMode;
          rematchGameId?: string;
      };

export type GetGameResult = { kind: 'not_found' } | { kind: 'ok'; payload: GetGamePayload };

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

    if (gameRecord.status === 'ACTIVE' && gameRecord.playMode !== 'local') {
        await gameStorage.ensureRoomStarted(gameId);
        const refreshed = await gameStorage.loadGame(gameId, { preferRoom: true });
        if (refreshed?.gameState) {
            gameRecord = refreshed;
        }
    }

    const playMode = gameRecord.playMode;
    if (!playMode) {
        throw new Error(`ACTIVE/COMPLETED game ${gameId} missing playMode`);
    }

    return {
        kind: 'ok',
        payload: {
            status: gameRecord.status,
            gameId: gameRecord.gameId,
            gameState: gameRecord.gameState,
            playMode,
            rematchGameId: gameRecord.rematchGameId
        }
    };
}
