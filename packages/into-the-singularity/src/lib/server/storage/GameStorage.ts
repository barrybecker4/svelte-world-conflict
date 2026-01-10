/**
 * Game storage service for Into the Singularity
 * Handles persistence of game state in Cloudflare KV
 */

import { KVStorageAdapter } from 'multiplayer-framework/server';
import type { GameRecord, PlayerRecord } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';
import { deserializeGameState } from '$lib/game/gameStateDeserializer';
import { serializeGameState } from '$lib/game/gameStateSerializer';

export class GameStorage {
    private storage: KVStorageAdapter;
    private platform: App.Platform | null = null;

    constructor(storage: KVStorageAdapter, platform?: App.Platform) {
        this.storage = storage;
        this.platform = platform || null;
    }

    /**
     * Create a game storage instance with platform auto-configuration
     */
    static create(platform: App.Platform): GameStorage {
        const kv = platform?.env?.INTO_THE_SINGULARITY_KV;
        if (!kv) {
            throw new Error('INTO_THE_SINGULARITY_KV binding not found');
        }
        const storageAdapter = new KVStorageAdapter(kv, 'INTO_THE_SINGULARITY_KV');
        return new GameStorage(storageAdapter, platform);
    }

    /**
     * Get a game by ID
     */
    async getGame(gameId: string): Promise<GameRecord | null> {
        try {
            const game = await this.storage.get<any>(`its_game:${gameId}`);
            if (!game) {
                return null;
            }

            // Deserialize game state if it exists
            if (game.gameState) {
                game.gameState = deserializeGameState(game.gameState);
            }

            // Deserialize playerSetups object back to Map
            if (game.playerSetups && typeof game.playerSetups === 'object' && !(game.playerSetups instanceof Map)) {
                game.playerSetups = new Map(Object.entries(game.playerSetups));
            }

            return game as GameRecord;
        } catch (error) {
            logger.error(`Error getting game ${gameId}:`, error);
            return null;
        }
    }

    /**
     * Save a game
     */
    async saveGame(game: GameRecord): Promise<void> {
        try {
            const recordToSave: any = {
                ...game,
                lastUpdated: Date.now(),
                // KV storage requires JSON-serializable data (Maps/Dates must be serialized)
                gameState: game.gameState
                    ? (serializeGameState(game.gameState as any) as any)
                    : game.gameState,
                // Serialize playerSetups Map to object
                playerSetups: game.playerSetups 
                    ? Object.fromEntries(game.playerSetups)
                    : undefined
            };
            await this.storage.put<any>(`its_game:${game.gameId}`, recordToSave);
        } catch (error) {
            logger.error(`Error saving game ${game.gameId}:`, error);
            throw error;
        }
    }

    /**
     * Delete a game
     */
    async deleteGame(gameId: string): Promise<void> {
        try {
            await this.storage.delete(`its_game:${gameId}`);
        } catch (error) {
            logger.error(`Error deleting game ${gameId}:`, error);
            throw error;
        }
    }

    /**
     * List all open games (PENDING status)
     */
    async listOpenGames(): Promise<GameRecord[]> {
        try {
            const result = await this.storage.list('its_game:');
            const games: GameRecord[] = [];

            for (const key of result.keys) {
                const game = await this.storage.get<GameRecord>(key.name);
                if (game && game.status === 'PENDING') {
                    // Deserialize game state if it exists
                    if (game.gameState) {
                        game.gameState = deserializeGameState(game.gameState);
                    }
                    games.push(game);
                }
            }

            return games.sort((a, b) => b.createdAt - a.createdAt);
        } catch (error) {
            logger.error('Error listing open games:', error);
            return [];
        }
    }

    /**
     * Add a player to a game
     */
    async addPlayer(gameId: string, player: PlayerRecord): Promise<void> {
        const game = await this.getGame(gameId);
        if (!game) {
            throw new Error(`Game ${gameId} not found`);
        }

        // Check if player already exists
        if (game.players.some(p => p.playerId === player.playerId)) {
            throw new Error(`Player ${player.playerId} already in game`);
        }

        // Check if game is full
        if (game.players.length >= game.gameState?.config.maxPlayers || 100) {
            throw new Error('Game is full');
        }

        game.players.push(player);
        await this.saveGame(game);
    }

    /**
     * Remove a player from a game
     */
    async removePlayer(gameId: string, playerId: string): Promise<void> {
        const game = await this.getGame(gameId);
        if (!game) {
            throw new Error(`Game ${gameId} not found`);
        }

        game.players = game.players.filter(p => p.playerId !== playerId);
        await this.saveGame(game);
    }
}
