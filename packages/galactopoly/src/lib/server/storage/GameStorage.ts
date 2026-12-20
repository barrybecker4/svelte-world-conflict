/**
 * Game Storage for Galactopoly
 * Handles persistence of game state in Cloudflare KV
 */
import type { GameRecord, GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import { createRoomCodeRegistry, logger, withRoomCode } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { GameStateStoreClient } from '#lib/server/storage/GameStateStoreClient.js';

export const roomCodes = createRoomCodeRegistry(WEBSOCKET_CONFIG, 'galactopoly', import.meta.env.DEV);

type OpenGamesList = {
    games: Pick<GameRecord, 'gameId' | 'roomCode' | 'createdAt' | 'players' | 'pendingConfiguration'>[];
};

export class GameStorage {
    private kv: App.Platform['env']['GALACTOPOLY_KV'];
    private platform: App.Platform | null = null;
    private stateStoreClient: GameStateStoreClient;

    constructor(kv: App.Platform['env']['GALACTOPOLY_KV'], platform?: App.Platform) {
        this.kv = kv;
        this.platform = platform || null;
        this.stateStoreClient = new GameStateStoreClient();
    }

    static create(platform: App.Platform): GameStorage {
        return new GameStorage(platform.env.GALACTOPOLY_KV, platform);
    }

    async loadGame(gameId: string): Promise<GameRecord | null> {
        const kvGame = await this.getGame(gameId);
        const doGame = await this.getGameStrong(gameId).catch(() => null);
        if (kvGame?.status === 'PENDING') {
            const kvStamp = kvGame.lastUpdateAt ?? kvGame.createdAt ?? 0;
            const doStamp = doGame?.lastUpdateAt ?? doGame?.createdAt ?? 0;
            const doIsActive = doGame?.status === 'ACTIVE' || doGame?.status === 'COMPLETED';
            if (doIsActive && doStamp > kvStamp) return doGame;
            return kvGame;
        }
        return doGame ?? kvGame;
    }

    async getGame(gameId: string): Promise<GameRecord | null> {
        try {
            try {
                const remote = await this.stateStoreClient.getGameRecord(gameId);
                if (remote && (remote.status === 'PENDING' || remote.status === 'ACTIVE')) {
                    return remote;
                }
            } catch {
                /* fall through to KV */
            }
            const data = await this.kv.get(`galactopoly_game:${gameId}`);
            if (!data) return null;
            return JSON.parse(data) as GameRecord;
        } catch (error) {
            logger.error(`Error getting Galactopoly game ${gameId}:`, error);
            return null;
        }
    }

    /**
     * Strongly-consistent read from Shared game-state store (PENDING or ACTIVE).
     */
    async getGameStrong(gameId: string): Promise<GameRecord | null> {
        return await this.stateStoreClient.getGameRecord(gameId);
    }

    saveGame(game: GameRecord): Promise<void> {
        return withRoomCode(roomCodes, game, () => this.persistGame(game));
    }

    private async persistGame(game: GameRecord): Promise<void> {
        try {
            if (game.status === 'PENDING') {
                try {
                    const { lastUpdateAt } = await this.stateStoreClient.putGameRecord(
                        game.gameId,
                        game
                    );
                    game.lastUpdateAt = lastUpdateAt;
                } catch (error) {
                    logger.warn(
                        `[GameStorage] PENDING remote save failed for ${game.gameId}; writing KV backup:`,
                        error
                    );
                }
            }

            await this.kv.put(`galactopoly_game:${game.gameId}`, JSON.stringify(game));

            // Update open games list
            if (game.status === 'PENDING') {
                await this.addToOpenGamesList(game);
            } else {
                await this.removeFromOpenGamesList(game.gameId);
            }
        } catch (error) {
            logger.error(`Error saving Galactopoly game ${game.gameId}:`, error);
            throw error;
        }
    }

    /**
     * Strongly-consistent write for ACTIVE games.
     * Uses optimistic locking (`expectedLastUpdateAt`) to avoid overwriting a newer record.
     *
     * Writes to DO only for ACTIVE. For COMPLETED: persists to KV and clears DO (reduces DO compute/storage).
     */
    async saveGameStrong(game: GameRecord, expectedLastUpdateAt?: number): Promise<{ lastUpdateAt: number }> {
        if (game.status === 'COMPLETED') {
            await this.saveGame(game);
            try {
                await this.stateStoreClient.deleteGameRecord(game.gameId);
            } catch (error) {
                logger.warn(`[GameStorage] Error deleting from DO for completed game ${game.gameId}:`, error);
            }
            return { lastUpdateAt: game.lastUpdateAt ?? Date.now() };
        }

        return withRoomCode(roomCodes, game, () => this.persistGameStrong(game, expectedLastUpdateAt));
    }

    private async persistGameStrong(game: GameRecord, expectedLastUpdateAt?: number): Promise<{ lastUpdateAt: number }> {
        const { lastUpdateAt } = await this.stateStoreClient.putGameRecord(game.gameId, game, expectedLastUpdateAt);
        game.lastUpdateAt = lastUpdateAt;

        // Update open games registry based on status
        if (game.status === 'PENDING') {
            await this.kv.put(`galactopoly_game:${game.gameId}`, JSON.stringify(game));
            await this.addToOpenGamesList(game);
        } else {
            await this.removeFromOpenGamesList(game.gameId);
            // PENDING games are stored in KV; ACTIVE state lives in the DO only.
            try {
                await this.kv.delete(`galactopoly_game:${game.gameId}`);
            } catch (error) {
                logger.warn(`[GameStorage] Error deleting KV pending record for ${game.gameId}:`, error);
            }
        }

        return { lastUpdateAt };
    }

    async getOpenGames(): Promise<GameRecord[]> {
        try {
            const openGamesList = await this.kv.get('galactopoly_games:open');
            if (!openGamesList) return [];

            const list = JSON.parse(openGamesList) as OpenGamesList;

            return list.games.map(gameInfo => ({
                gameId: gameInfo.gameId,
                roomCode: gameInfo.roomCode,
                status: 'PENDING' as const,
                createdAt: gameInfo.createdAt,
                lastUpdateAt: gameInfo.createdAt,
                players: gameInfo.players || [],
                gameType: 'MULTIPLAYER' as const,
                pendingConfiguration: gameInfo.pendingConfiguration
            }));
        } catch (error) {
            logger.error('Error getting open Galactopoly games:', error);
            return [];
        }
    }

    private async addToOpenGamesList(game: GameRecord): Promise<void> {
        try {
            const listData = await this.kv.get('galactopoly_games:open');
            let list: OpenGamesList;

            if (listData) {
                list = JSON.parse(listData);
            } else {
                list = { games: [] };
            }

            // Remove if already exists
            list.games = list.games.filter(g => g.gameId !== game.gameId);

            // Add to front
            list.games.unshift({
                gameId: game.gameId,
                roomCode: game.roomCode,
                createdAt: game.createdAt,
                players: game.players,
                pendingConfiguration: game.pendingConfiguration
            });

            // Keep only last 50 games
            list.games = list.games.slice(0, 50);

            await this.kv.put('galactopoly_games:open', JSON.stringify(list));
        } catch (error) {
            logger.error('Error adding game to open games list:', error);
        }
    }

    private async removeFromOpenGamesList(gameId: string): Promise<void> {
        try {
            const listData = await this.kv.get('galactopoly_games:open');
            if (!listData) return;

            const list = JSON.parse(listData) as { games: Array<{ gameId: string }> };
            list.games = list.games.filter(g => g.gameId !== gameId);

            await this.kv.put('galactopoly_games:open', JSON.stringify(list));
        } catch (error) {
            logger.error('Error removing game from open games list:', error);
        }
    }

    async deleteGame(gameId: string): Promise<void> {
        // Try to delete from DO (for ACTIVE/COMPLETED games)
        // Fail fast on errors - don't silently ignore
        try {
            await this.stateStoreClient.deleteGameRecord(gameId);
        } catch (error) {
            // If DO delete fails, still try KV delete (game might be PENDING)
            // But log the error for visibility
            logger.warn(`[GameStorage] DO delete failed for game ${gameId}, continuing with KV delete:`, error);
        }

        // Delete from KV (for PENDING games, or as cleanup)
        await this.kv.delete(`galactopoly_game:${gameId}`);
        await Promise.all([this.removeFromOpenGamesList(gameId), roomCodes.release(gameId)]);

        logger.debug(`Deleted Galactopoly game: ${gameId}`);
    }
}
