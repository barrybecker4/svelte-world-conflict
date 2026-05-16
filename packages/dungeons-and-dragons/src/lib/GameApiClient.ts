import type { GameRecord, PlayerSetup } from '$lib/game/types';

export class GameApiClient {
    static async createGame(body: {
        playerName: string;
        playerSetup: PlayerSetup;
        maxPlayers?: number;
        scenarioId?: string;
    }): Promise<{
        gameId: string;
        playerSlotIndex: number;
        game: GameRecord;
    }> {
        const res = await fetch('/api/game/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        if (!res.ok) throw new Error((await res.json()).error ?? 'Failed to create game');
        return res.json();
    }

    static async getGameState(gameId: string, forSlot?: number): Promise<GameRecord> {
        const q = forSlot != null ? `?forSlot=${forSlot}` : '';
        const res = await fetch(`/api/game/${gameId}${q}`, { cache: 'no-store' });
        if (!res.ok) throw new Error('Failed to load game');
        const data = await res.json();
        return data.game ?? data;
    }

    static async joinGame(
        gameId: string,
        playerName: string,
        playerSetup: PlayerSetup,
        slotIndex?: number
    ): Promise<{ game: GameRecord; playerSlotIndex: number }> {
        const res = await fetch(`/api/game/${gameId}/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerName, playerSetup, slotIndex })
        });
        if (!res.ok) throw new Error((await res.json()).error ?? 'Failed to join');
        return res.json();
    }

    static async startGame(gameId: string, hostSlotIndex: number): Promise<GameRecord> {
        const res = await fetch(`/api/game/${gameId}/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hostSlotIndex })
        });
        if (!res.ok) throw new Error((await res.json()).error ?? 'Failed to start');
        const data = await res.json();
        return data.game;
    }

    static async pauseGame(gameId: string): Promise<void> {
        await fetch(`/api/game/${gameId}/pause`, { method: 'POST' });
    }

    static async resumeGame(gameId: string): Promise<GameRecord> {
        const res = await fetch(`/api/game/${gameId}/resume`, { method: 'POST' });
        if (!res.ok) throw new Error('Failed to resume');
        const data = await res.json();
        return data.game;
    }

    static async listOpenGames(): Promise<{ games: unknown[] }> {
        const res = await fetch('/api/games/open');
        if (!res.ok) return { games: [] };
        return res.json();
    }
}
