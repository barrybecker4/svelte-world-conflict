import {
    GameCacheCoordinator as FrameworkCoordinator,
    clearRoomCodeIndexForGame
} from 'multiplayer-framework/shared';
import type { GameRecord } from './types';
import type { KVStorage } from './KVStorage';
import { updateOpenGamesCache, removeFromOpenGamesCache } from './OpenGamesCache';
import { updateActiveGamesCache, removeFromActiveGamesCache } from './ActiveGamesCache';

export class GameCacheCoordinator extends FrameworkCoordinator<GameRecord> {
    private readonly kv: KVStorage;

    constructor(storage: KVStorage) {
        super(storage, {
            updateOpenGamesCache,
            removeFromOpenGamesCache,
            updateActiveGamesCache,
            removeFromActiveGamesCache
        });
        this.kv = storage;
    }

    override async onGameSaved(game: GameRecord, previousStatus?: string): Promise<void> {
        await super.onGameSaved(game, previousStatus);
        if (game.status !== 'PENDING') {
            await clearRoomCodeIndexForGame(this.kv, game.gameId, game.roomCode);
        }
    }

    override async onGameDeleted(gameId: string): Promise<void> {
        await clearRoomCodeIndexForGame(this.kv, gameId);
        await super.onGameDeleted(gameId);
    }
}
