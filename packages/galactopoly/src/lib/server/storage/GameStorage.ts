/**
 * Game Storage for Galactopoly
 * Handles persistence of game state in Cloudflare KV
 */
import type { GameRecord, GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import { logger } from 'multiplayer-framework/shared';
import { GameStateStoreClient } from '$lib/server/storage/GameStateStoreClient';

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

    async getGame(gameId: string): Promise<GameRecord | null> {
        try {
            const data = await this.kv.get(`galactopoly_game:${gameId}`);
            if (!data) return null;
            return JSON.parse(data) as GameRecord;
        } catch (error) {
            logger.error(`Error getting Galactopoly game ${gameId}:`, error);
            return null;
        }
    }

    /**
     * Strongly-consistent read for ACTIVE games.
     * - Prefer Durable Object store (via websocket worker `/state`)
     * - Fallback to KV for PENDING games or migration seeding
     */
    async getGameStrong(gameId: string): Promise<GameRecord | null> {
        // Try strongly-consistent DO store first
        try {
            const record = await this.stateStoreClient.getGameRecord(gameId);
            if (record) return record;
        } catch (error) {
            logger.warn(`Error getting Galactopoly game ${gameId} from DO store (falling back to KV):`, error);
        }

        // Fallback to KV (PENDING games, or not-yet-migrated ACTIVE games)
        const kvGame = await this.getGame(gameId);
        if (!kvGame) return null;

        // Best-effort migration: if KV has an ACTIVE record, seed DO store so subsequent reads are consistent.
        if (kvGame.status === 'ACTIVE' && kvGame.gameState) {
            this.stateStoreClient
                .putGameRecord(gameId, kvGame)
                .catch(err => logger.warn(`Failed to seed DO store for Galactopoly game ${gameId}:`, err));
        }

        return kvGame;
    }

    async saveGame(game: GameRecord): Promise<void> {
        try {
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
     * Note: we still write a non-authoritative snapshot to KV to preserve existing behavior
     * (e.g., open-games list removal, basic introspection).
     */
    async saveGameStrong(game: GameRecord, expectedLastUpdateAt?: number): Promise<{ lastUpdateAt: number }> {
        const { lastUpdateAt } = await this.stateStoreClient.putGameRecord(game.gameId, game, expectedLastUpdateAt);

        // Keep KV snapshot in sync (non-authoritative)
        game.lastUpdateAt = lastUpdateAt;
        await this.saveGame(game);

        return { lastUpdateAt };
    }

    async getOpenGames(): Promise<GameRecord[]> {
        try {
            const openGamesList = await this.kv.get('galactopoly_games:open');
            if (!openGamesList) return [];
            
            const list = JSON.parse(openGamesList) as { games: Array<{ gameId: string; createdAt: number; players: any[]; pendingConfiguration?: any }> };
            
            return list.games.map(gameInfo => ({
                gameId: gameInfo.gameId,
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
            let list: { games: Array<{ gameId: string; createdAt: number; players: any[]; pendingConfiguration?: any }> };
            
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
        try {
            // Best effort: delete from DO store
            this.stateStoreClient.deleteGameRecord(gameId).catch(() => {});

            // Delete the game from KV storage
            await this.kv.delete(`galactopoly_game:${gameId}`);
            
            // Remove from open games list
            await this.removeFromOpenGamesList(gameId);
            
            logger.debug(`Deleted Galactopoly game: ${gameId}`);
        } catch (error) {
            logger.error(`Error deleting Galactopoly game ${gameId}:`, error);
            throw error;
        }
    }
}

