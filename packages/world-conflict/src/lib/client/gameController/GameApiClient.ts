import type { GameStateData, PendingGameData, PlayerSlot } from '#lib/game/entities/gameTypes.js';

// ============================================================================
// Response Types
// ============================================================================

import type { MoveMetadata } from '#lib/server/storage/types.js';

export interface EndTurnResponse {
    success?: boolean;
    gameState?: GameStateData;
    /** State right after human end turn (income + temple soldiers), before AI moves. */
    gameStateAfterHuman?: GameStateData;
    /** AI moves with attack sequences for post-end-turn replay (acting player only). */
    aiReplayMoves?: MoveMetadata[];
    message?: string;
    actionSeq?: number;
    actionsApplied?: number;
}

export interface ResignResponse {
    gameEnded?: boolean;
}

export interface PurchaseUpgradeResponse {
    gameState?: GameStateData;
}

export interface BattleMove {
    sourceRegionIndex: number;
    targetRegionIndex: number;
    soldierCount: number;
    gameState: GameStateData;
}

export interface BattleResult {
    success: boolean;
    gameState?: GameStateData;
    attackSequence?: any[];
    error?: string;
}

export interface GameStateResponse {
    worldConflictState?: GameStateData;
    status?: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    gameId?: string;
    roomCode?: string;
    players?: Array<{ slotIndex: number; name: string }>;
    pendingConfiguration?: {
        playerSlots: PlayerSlot[];
    };
    rematchGameId?: string;
    rematchArrivedSlots?: number[];
    hostSlotIndex?: number;
}

export interface CreateGameConfig {
    playerName: string;
    gameType?: string;
    mapSize?: string;
    aiDifficulty?: string;
    maxTurns?: number;
    timeLimit?: number;
    playerSlots?: PlayerSlot[];
    selectedMapRegions?: any[];
    selectedMapState?: any;
    settings?: any;
}

export interface CreateGameResponse {
    gameId: string;
    roomCode?: string;
    player: {
        slotIndex: number;
        name: string;
    };
    playerSlotIndex: number;
    gameState?: GameStateData;
    message?: string;
}

export interface OpenGame {
    gameId: string;
    roomCode?: string;
    status: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    gameType: string;
    timeRemaining: number;
    pendingConfiguration?: {
        playerSlots: PlayerSlot[];
    };
    players: Array<{ slotIndex: number; name: string }>;
}

export interface JoinGameResponse {
    player: {
        name: string;
        slotIndex: number;
        isAI: boolean;
    };
}

export interface StartGameResponse {
    success: boolean;
    gameState?: GameStateData;
}

export interface LeaveGameResponse {
    success: boolean;
}

/**
 * Client for making API calls to the game server.
 *
 * Instance methods require a gameId (for game-specific operations).
 * Static methods are for global operations (creating games, listing open games).
 */
export class GameApiClient {
    constructor(private gameId: string) {}

    /**
     * Handle API response - throws on error, returns JSON on success
     */
    private static async handleResponse<T>(response: Response, operation: string): Promise<T> {
        if (!response.ok) {
            const errorData = (await response.json().catch(() => ({}))) as {
                error?: string;
            };
            throw new Error(errorData.error || `Failed to ${operation}`);
        }
        return response.json() as Promise<T>;
    }

    // ==========================================================================
    // Static Methods (Global Operations)
    // ==========================================================================

    /**
     * Create a new game
     */
    static async createGame(config: CreateGameConfig): Promise<CreateGameResponse> {
        const response = await fetch('/api/game/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                playerName: config.playerName,
                gameType: config.gameType || 'MULTIPLAYER',
                mapSize: config.mapSize,
                aiDifficulty: config.aiDifficulty,
                maxTurns: config.maxTurns,
                timeLimit: config.timeLimit,
                playerSlots: config.playerSlots,
                selectedMapRegions: config.selectedMapRegions,
                selectedMapState: config.selectedMapState,
                settings: config.settings
            })
        });

        return GameApiClient.handleResponse<CreateGameResponse>(response, 'create game');
    }

    /**
     * List all open games in the lobby
     */
    static async listOpenGames(): Promise<OpenGame[]> {
        const response = await fetch('/api/games/open');
        const data = await GameApiClient.handleResponse<{ games: OpenGame[] }>(response, 'load open games');
        return data.games;
    }

    // ==========================================================================
    // Instance Methods (Game-Specific Operations)
    // ==========================================================================

    /**
     * Get the current game state
     */
    async getGameState(): Promise<GameStateResponse> {
        const response = await fetch(`/api/game/${this.gameId}`, { cache: 'no-store' });
        return GameApiClient.handleResponse<GameStateResponse>(response, 'load game state');
    }

    /**
     * Join a game in a specific slot, or (no preferredSlot) let the server pick the first free open slot
     */
    async joinGame(playerName: string, preferredSlot?: number): Promise<JoinGameResponse> {
        const response = await fetch(`/api/game/${this.gameId}/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerName, preferredSlot })
        });

        return GameApiClient.handleResponse<JoinGameResponse>(response, 'join game');
    }

    /**
     * Start a pending game (host only)
     */
    async startGame(): Promise<StartGameResponse> {
        const response = await fetch(`/api/game/${this.gameId}/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        return GameApiClient.handleResponse<StartGameResponse>(response, 'start game');
    }

    /**
     * Leave a game (from waiting room)
     */
    async leaveGame(playerId: string, playerName?: string): Promise<LeaveGameResponse> {
        const response = await fetch(`/api/game/${this.gameId}/quit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, playerName })
        });

        return GameApiClient.handleResponse<LeaveGameResponse>(response, 'leave game');
    }

    /**
     * End the current player's turn
     */
    async endTurn(playerId: string, pendingMoves?: any[]): Promise<EndTurnResponse> {
        const response = await fetch(`/api/game/${this.gameId}/end-turn`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                playerId,
                moves: pendingMoves || []
            })
        });

        return GameApiClient.handleResponse<EndTurnResponse>(response, 'end turn');
    }

    /**
     * Resign from the game (during active gameplay)
     */
    async resign(playerId: string): Promise<ResignResponse> {
        const response = await fetch(`/api/game/${this.gameId}/quit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                playerId,
                reason: 'RESIGN'
            })
        });

        return GameApiClient.handleResponse<ResignResponse>(response, 'resign from game');
    }

    async rematch(playerSlotIndex: number): Promise<{ rematchGameId: string; created: boolean }> {
        const response = await fetch(`/api/game/${this.gameId}/rematch`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlotIndex })
        });
        return GameApiClient.handleResponse(response, 'create rematch');
    }

    async arrive(playerSlotIndex: number): Promise<{ started: boolean }> {
        const response = await fetch(`/api/game/${this.gameId}/arrive`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlotIndex })
        });
        return GameApiClient.handleResponse(response, 'record rematch arrival');
    }

    /**
     * Trigger AI turn processing on the server
     */
    async triggerAiProcessing(): Promise<void> {
        const response = await fetch(`/api/game/${this.gameId}/process-ai`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        if (!response.ok) {
            const errorData = (await response.json().catch(() => ({}))) as {
                error?: string;
            };
            throw new Error(errorData.error || 'Failed to trigger AI processing');
        }
    }
}
