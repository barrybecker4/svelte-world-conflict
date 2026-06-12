import type { TankBattleState } from '$lib/game/entities/gameTypes';

export class GameApiClient {
    private static async makeApiRequest<T>(url: string, options?: RequestInit, errorMessage?: string): Promise<T> {
        const response = await fetch(url, options);
        if (!response.ok) {
            const error = (await response.json().catch(() => ({}))) as { error?: string };
            throw new Error(error.error || errorMessage || 'API request failed');
        }
        return response.json();
    }

    static async createGame(request: Record<string, unknown>) {
        return this.makeApiRequest('/api/game/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(request)
        }, 'Failed to create game');
    }

    static async getGame(gameId: string) {
        return this.makeApiRequest(`/api/game/${gameId}`, undefined, 'Failed to get game');
    }

    static async joinGame(gameId: string, playerName: string, slotIndex: number) {
        return this.makeApiRequest(`/api/game/${gameId}/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerName, slotIndex })
        }, 'Failed to join game');
    }

    static async startGame(gameId: string) {
        return this.makeApiRequest(`/api/game/${gameId}/start`, { method: 'POST' }, 'Failed to start game');
    }

    static async sendInput(gameId: string, slotIndex: number, input: Record<string, boolean>) {
        return this.makeApiRequest(`/api/game/${gameId}/input`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slotIndex, input })
        }, 'Failed to send input');
    }

    static async processTicks(gameId?: string) {
        return this.makeApiRequest<{ success: boolean; gameState?: TankBattleState }>(
            '/api/admin/process-ticks',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(gameId ? { gameId } : {})
            },
            'Failed to process ticks'
        );
    }

    static async getOpenGames() {
        return this.makeApiRequest<{ games: Record<string, unknown>[] }>('/api/games/open');
    }

    static async leaveGame(gameId: string, slotIndex: number) {
        return this.makeApiRequest(`/api/game/${gameId}/leave`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slotIndex })
        }, 'Failed to leave game');
    }
}
