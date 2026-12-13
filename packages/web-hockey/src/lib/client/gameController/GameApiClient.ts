import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';

export class GameApiClient {
    private static async makeApiRequest<T>(url: string, options?: RequestInit, errorMessage?: string): Promise<T> {
        const response = await fetch(url, options);
        if (!response.ok) {
            const error = (await response.json().catch(() => ({}))) as { error?: string };
            throw new Error(error.error || errorMessage || 'API request failed');
        }
        return response.json();
    }

    static async createGame(request: Record<string, unknown>): Promise<unknown> {
        return this.makeApiRequest(
            '/api/game/new',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(request)
            },
            'Failed to create game'
        );
    }

    static async getGame(gameId: string): Promise<unknown> {
        return this.makeApiRequest(`/api/game/${gameId}`, undefined, 'Failed to get game');
    }

    static async joinGame(gameId: string, playerName: string): Promise<unknown> {
        return this.makeApiRequest(
            `/api/game/${gameId}/join`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerName })
            },
            'Failed to join game'
        );
    }

    static async startGame(gameId: string, playerSlotIndex: number): Promise<unknown> {
        return this.makeApiRequest(
            `/api/game/${gameId}/start`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerSlotIndex })
            },
            'Failed to start game'
        );
    }

    static async getOpenGames() {
        return this.makeApiRequest<{ games: Record<string, unknown>[] }>('/api/games/open');
    }

    static async resolveRoomCode(code: string): Promise<{ gameId: string; roomCode: string }> {
        return this.makeApiRequest(
            `/api/games/code/${encodeURIComponent(code)}`,
            undefined,
            'Failed to look up room code'
        );
    }

    static async quickPlay(playerName: string): Promise<{
        action: 'join' | 'create';
        gameId: string;
        player?: { slotIndex: number; name: string };
        roomCode?: string;
    }> {
        return this.makeApiRequest(
            '/api/game/quick-play',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerName })
            },
            'Failed to start quick play'
        );
    }

    static async leaveGame(gameId: string, slotIndex: number): Promise<unknown> {
        return this.makeApiRequest(
            `/api/game/${gameId}/leave`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slotIndex })
            },
            'Failed to leave game'
        );
    }

    static async resign(gameId: string, slotIndex: number): Promise<unknown> {
        return this.makeApiRequest(
            `/api/game/${gameId}/resign`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slotIndex })
            },
            'Failed to resign'
        );
    }

    static async completeLocalGame(gameId: string, gameState: WebHockeyState): Promise<void> {
        await this.makeApiRequest(
            `/api/game/${gameId}/complete`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameState })
            },
            'Failed to complete local game'
        );
    }

    static async rematch(
        gameId: string,
        playerSlotIndex: number,
        gameState?: WebHockeyState
    ): Promise<{ rematchGameId: string; created: boolean }> {
        const body: { playerSlotIndex: number; gameState?: WebHockeyState } = { playerSlotIndex };
        if (gameState) body.gameState = gameState;
        return this.makeApiRequest(
            `/api/game/${gameId}/rematch`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            },
            'Failed to create rematch'
        );
    }

    static async arrive(
        gameId: string,
        playerSlotIndex: number
    ): Promise<{ started: boolean }> {
        return this.makeApiRequest(
            `/api/game/${gameId}/arrive`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerSlotIndex })
            },
            'Failed to record rematch arrival'
        );
    }
}
