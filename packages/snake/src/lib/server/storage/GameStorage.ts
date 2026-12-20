/**
 * GameStorage - Persistence layer for Snake games
 */

import type { Player } from '#lib/game/entities/gameTypes.js';
import { KVStorage } from './KVStorage';
import {
    createRoomCodeRegistry,
    withRoomCode,
    createWorkerGameRecordStore,
    type WorkerGameRecordStore,
    logger
} from 'multiplayer-framework/shared';
import { createTickRoomPagesStorage, type TickRoomPagesStorage } from 'multiplayer-framework/server';
import {
    addPlayerToGame as addPlayerToGameOp,
    removePlayerFromGame as removePlayerFromGameOp,
    canGameStart as canGameStartOp,
    type AddPlayerResult
} from './GameRecordOperations';
import type { GameRecord } from './types';
import { GameCacheCoordinator } from './GameCacheCoordinator';
import { SnakeRoomClient } from '#lib/server/room/SnakeRoomClient.js';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { recordGameStatsAfterSave } from './gameStatsAfterSave';
import { getOpenGames } from './openGamesListing';

const GAME_KEY_PREFIX = 'sn_game:';

export type { GameRecord };

export const roomCodes = createRoomCodeRegistry(WEBSOCKET_CONFIG, 'snake', import.meta.env.DEV);

export class GameStorage {
    private storage: KVStorage;
    private platform: App.Platform;
    private cacheCoordinator: GameCacheCoordinator;
    private remoteStore: WorkerGameRecordStore<GameRecord>;
    private hybrid: TickRoomPagesStorage<GameRecord>;

    constructor(platform: App.Platform) {
        this.storage = new KVStorage(platform);
        this.platform = platform;
        this.remoteStore = createWorkerGameRecordStore<GameRecord>({
            websocketConfig: WEBSOCKET_CONFIG,
            useLocal: () => !!(import.meta.env.DEV ?? false)
        });
        this.cacheCoordinator = new GameCacheCoordinator(this.storage);
        this.hybrid = createTickRoomPagesStorage({
            kv: this.storage,
            keyPrefix: GAME_KEY_PREFIX,
            roomClient: SnakeRoomClient.create(platform),
            remoteStore: this.remoteStore,
            offlineHint: 'Start it with: npm run dev:wrangler -w snake (or npm run dev:full -w snake)',
            isLocalActive: game => game.playMode === 'local',
            onAfterSave: async (game, previousStatus) => {
                await recordGameStatsAfterSave(this.platform, game, previousStatus);
                await this.cacheCoordinator.onGameSaved(game, previousStatus);
                if (game.status === 'COMPLETED' && previousStatus === 'ACTIVE') {
                    logger.info(
                        `Game ${game.gameId} completed. Winners: ${game.gameState?.matchWinnerIds?.join(',') ?? 'draw'}`
                    );
                }
            }
        });
    }

    static create(platform: App.Platform): GameStorage {
        return new GameStorage(platform);
    }

    saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        return withRoomCode(roomCodes, game, () => this.hybrid.saveGame(game, expectedLastUpdateAt));
    }

    ensureRoomStarted(gameId: string): Promise<boolean> {
        return this.hybrid.ensureRoomStarted(gameId);
    }

    loadGame(gameId: string, options?: { preferKv?: boolean; preferRoom?: boolean }): Promise<GameRecord | null> {
        return this.hybrid.loadGame(gameId, options);
    }

    loadPendingGame(gameId: string): Promise<GameRecord | null> {
        return this.hybrid.loadPendingGame(gameId);
    }

    async deleteGame(gameId: string): Promise<void> {
        const key = `${GAME_KEY_PREFIX}${gameId}`;

        try {
            await this.remoteStore.deleteGame(gameId);
        } catch (error) {
            logger.warn(`[GameStorage] DO delete failed for game ${gameId}, continuing with KV delete:`, error);
        }

        await this.storage.delete(key);
        await Promise.all([this.cacheCoordinator.onGameDeleted(gameId), roomCodes.release(gameId)]);
    }

    getOpenGames(): Promise<GameRecord[]> {
        return getOpenGames({
            storage: this.storage,
            loadFromKv: gameId => this.hybrid.loadFromKv(gameId),
            deleteGame: gameId => this.deleteGame(gameId)
        });
    }

    async addPlayerToGameFromRecord(game: GameRecord, player: Player, slotIndex: number): Promise<AddPlayerResult> {
        return addPlayerToGameOp(game, player, slotIndex, (g, expected) => this.saveGame(g, expected));
    }

    async removePlayerFromGame(gameId: string, slotIndex: number): Promise<boolean> {
        const game = await this.loadGame(gameId);
        if (!game) return false;
        return removePlayerFromGameOp(game, slotIndex, (g, expected) => this.saveGame(g, expected));
    }

    async canGameStart(gameId: string): Promise<boolean> {
        const game = await this.loadGame(gameId);
        if (!game) return false;
        return canGameStartOp(game);
    }
}
