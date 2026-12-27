/**
 * Game management API methods
 * Handles game lifecycle: create, join, start, leave, get state
 */

import type { GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import type { GalactopolyActionPresentation } from '#lib/game/actions/types.js';
import type { GameApiClient } from '../GameApiClient';

/**
 * Create a new game
 */
export async function createGame(data: {
    playerName: string;
    playerSlots: PlayerSlot[];
    settings: GameSettings;
}): Promise<{
    gameId: string;
    roomCode?: string;
    player: { slotIndex: number; name: string };
    gameState?: any;
    presentation?: GalactopolyActionPresentation;
}> {
    const { GameApiClient } = await import('../GameApiClient');
    const result = await GameApiClient.makeApiRequest<{
        gameId: string;
        roomCode?: string;
        player: { slotIndex: number; name: string };
        gameState?: any;
        presentation?: GalactopolyActionPresentation;
    }>(
        '/api/game/new',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        },
        'Failed to create game'
    );
    return GameApiClient.normalizeResponse(result);
}

/**
 * Get list of open games
 */
export async function getOpenGames(): Promise<
    Array<{
        gameId: string;
        roomCode?: string;
        status: string;
        creator: string;
        playerCount: number;
        maxPlayers: number;
        createdAt: number;
        gameType: string;
        pendingConfiguration?: any;
        players: Array<{ slotIndex: number; name: string; isAI?: boolean }>;
    }>
> {
    const { GameApiClient } = await import('../GameApiClient');
    const result = await GameApiClient.makeApiRequest<{ games: Array<{
        gameId: string;
        roomCode?: string;
        status: string;
        creator: string;
        playerCount: number;
        maxPlayers: number;
        createdAt: number;
        gameType: string;
        pendingConfiguration?: any;
        players: Array<{ slotIndex: number; name: string; isAI?: boolean }>;
    }> }>('/api/games/open', undefined, 'Failed to get open games');
    return result.games;
}

/**
 * Get current game state
 */
export async function getGameState(this: GameApiClient): Promise<any> {
    return this.makeRequest('', { method: 'GET' }, 'Failed to get game state');
}

/**
 * Join an existing game
 */
export async function joinGame(
    this: GameApiClient,
    playerName: string,
    slotIndex: number
): Promise<{
    success: boolean;
    gameStarted?: boolean;
    player: { slotIndex: number; name: string };
    presentation?: GalactopolyActionPresentation;
}> {
    return this.makeRequest(
        '/join',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerName, slotIndex })
        },
        'Failed to join game'
    );
}

/**
 * Start the game
 */
export async function startGame(
    this: GameApiClient,
    options: { startAnyway?: boolean } = {}
): Promise<{
    success: boolean;
    gameState?: any;
    presentation?: GalactopolyActionPresentation;
}> {
    return this.makeRequest(
        '/start',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(options)
        },
        'Failed to start game'
    );
}

/**
 * Leave the game
 */
export async function leaveGame(this: GameApiClient, playerId: string): Promise<any> {
    return this.makeRequest(
        '/leave',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId })
        },
        'Failed to leave game'
    );
}

/**
 * Notify the server that this player has an active WebSocket again (clears disconnect skip in turn order).
 */
export async function notifyPlayerReconnect(this: GameApiClient, playerId: string): Promise<void> {
    await this.makeRequest(
        '/player-event',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'reconnect', playerId, timestamp: Date.now() })
        },
        'Failed to notify player reconnect'
    );
}
