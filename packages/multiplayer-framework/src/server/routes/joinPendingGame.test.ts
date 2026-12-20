import { describe, expect, it, vi } from 'vitest';
import { createJoinPendingGameHandler } from './joinPendingGame';

type Player = { slotIndex: number; name: string; isAI?: boolean };
type Game = {
    status: string;
    players: Player[];
    rematchArrivedSlots?: number[];
    pendingConfiguration?: { playerSlots: Array<{ slotIndex: number; type: string }> };
    gameState?: { tick: number };
};

function pendingGame(overrides: Partial<Game> = {}): Game {
    return {
        status: 'PENDING',
        players: [{ slotIndex: 0, name: 'Host' }],
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set' },
                { slotIndex: 1, type: 'Open' }
            ]
        },
        ...overrides
    };
}

describe('createJoinPendingGameHandler', () => {
    it('requires playerName', async () => {
        const handler = createJoinPendingGameHandler({
            createStorage: () => ({
                loadGame: async () => null,
                addPlayerToGameFromRecord: async () => ({ ok: true as const }),
                removePlayerFromGame: async () => true,
                canGameStart: async () => false
            }),
            createPlayer: (name, slotIndex) => ({ name, slotIndex }),
            startGame: async () => ({ success: false }),
            notifyRosterChange: async () => undefined
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({})
            }),
            platform: {}
        });

        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'Player name is required' });
    });

    it('joins an open slot and dual-channel notifies while still pending', async () => {
        const game = pendingGame();
        const notifyRosterChange = vi.fn(async () => undefined);
        const playerJoined = vi.fn(async () => undefined);
        const loadGame = vi.fn().mockResolvedValueOnce(game).mockResolvedValueOnce(game);

        const handler = createJoinPendingGameHandler({
            createStorage: () => ({
                loadGame,
                addPlayerToGameFromRecord: async (record, player) => {
                    record.players.push(player);
                    return { ok: true as const };
                },
                removePlayerFromGame: async () => true,
                canGameStart: async () => false
            }),
            createPlayer: (name, slotIndex) => ({ name, slotIndex }),
            startGame: async () => ({ success: false }),
            notifyRosterChange,
            playerJoined
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ playerName: 'Joiner' })
            }),
            platform: {}
        });

        expect(response.status).toBe(200);
        const body = await response.json();
        expect(body.success).toBe(true);
        expect(body.gameStarted).toBe(false);
        expect(body.player).toEqual({ name: 'Joiner', slotIndex: 1 });
        expect(playerJoined).toHaveBeenCalledWith('g1', { name: 'Joiner', slotIndex: 1 });
        expect(notifyRosterChange).toHaveBeenCalledWith(game, false);
    });

    it('auto-starts when lobby is full and notifies started', async () => {
        const game = pendingGame();
        const startedGame: Game = {
            status: 'ACTIVE',
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: 'Joiner' }
            ],
            gameState: { tick: 0 }
        };
        const notifyRosterChange = vi.fn(async () => undefined);
        const startGame = vi.fn(async () => ({
            success: true as const,
            gameState: startedGame.gameState,
            game: startedGame
        }));

        const handler = createJoinPendingGameHandler({
            createStorage: () => ({
                loadGame: async () => game,
                addPlayerToGameFromRecord: async (record, player) => {
                    record.players.push(player);
                    return { ok: true as const };
                },
                removePlayerFromGame: async () => true,
                canGameStart: async () => true
            }),
            createPlayer: (name, slotIndex) => ({ name, slotIndex }),
            startGame,
            notifyRosterChange
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ playerName: 'Joiner' })
            }),
            platform: {}
        });

        expect(response.status).toBe(200);
        const body = await response.json();
        expect(body.gameStarted).toBe(true);
        expect(body.gameState).toEqual({ tick: 0 });
        expect(startGame).toHaveBeenCalled();
        expect(notifyRosterChange).toHaveBeenCalledWith(startedGame, true);
    });

    it.each([
        { arrived: [], starts: false },
        { arrived: [0], starts: true }
    ])('counts an explicit join as an arrival but waits for rematch peers ($arrived)', async ({ arrived, starts }) => {
        const game = pendingGame({ rematchArrivedSlots: arrived });
        game.players.push({ slotIndex: 2, name: 'Bot', isAI: true });
        game.pendingConfiguration!.playerSlots.push({ slotIndex: 2, type: 'AI' });
        const notifyRosterChange = vi.fn(async () => undefined);
        const startGame = vi.fn(async () => ({ success: true, game: { ...game, status: 'ACTIVE' } }));
        const savedArrivals: number[][] = [];

        const handler = createJoinPendingGameHandler({
            createStorage: () => ({
                loadGame: async () => game,
                addPlayerToGameFromRecord: async (record: Game, player) => {
                    record.players.push(player);
                    record.pendingConfiguration!.playerSlots[1]!.type = 'Set';
                    savedArrivals.push([...(record.rematchArrivedSlots ?? [])]);
                    return { ok: true as const };
                },
                removePlayerFromGame: async () => true,
                canGameStart: async () => true
            }),
            createPlayer: (name, slotIndex) => ({ name, slotIndex }),
            startGame,
            notifyRosterChange
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ playerName: 'Joiner' })
            }),
            platform: {}
        });

        expect(response.status).toBe(200);
        const body = await response.json();
        expect(savedArrivals).toEqual([[...arrived, 1]]);
        expect(body.gameStarted).toBe(starts);
        expect(startGame).toHaveBeenCalledTimes(starts ? 1 : 0);
        expect(notifyRosterChange).toHaveBeenCalledWith(expect.anything(), starts);
    });

    it('does not start on behalf of a later join that filled another seat', async () => {
        const game = pendingGame();
        game.pendingConfiguration!.playerSlots.push({ slotIndex: 2, type: 'Open' });
        const startGame = vi.fn(async () => ({ success: false }));
        const handler = createJoinPendingGameHandler({
            createStorage: () => ({
                loadGame: async () => game,
                addPlayerToGameFromRecord: async (record, player) => {
                    record.players.push(player);
                    record.pendingConfiguration!.playerSlots[1]!.type = 'Set';
                    return { ok: true as const };
                },
                removePlayerFromGame: async () => true,
                canGameStart: async () => true
            }),
            createPlayer: (name, slotIndex) => ({ name, slotIndex }),
            startGame,
            notifyRosterChange: async () => undefined
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ playerName: 'Joiner' })
            }),
            platform: {}
        });
        expect(response.status).toBe(200);
        expect(startGame).not.toHaveBeenCalled();
    });

    it('hard-fails and rolls back the seat when auto-start fails after seat claim', async () => {
        const game = pendingGame();
        const notifyRosterChange = vi.fn(async () => undefined);
        const playerJoined = vi.fn(async () => undefined);
        const removePlayerFromGame = vi.fn(async (_gameId: string, slotIndex: number) => {
            game.players = game.players.filter(p => p.slotIndex !== slotIndex);
            return true;
        });

        const handler = createJoinPendingGameHandler({
            createStorage: () => ({
                loadGame: async () => game,
                addPlayerToGameFromRecord: async (record, player) => {
                    record.players.push(player);
                    return { ok: true as const };
                },
                removePlayerFromGame,
                canGameStart: async () => true
            }),
            createPlayer: (name, slotIndex) => ({ name, slotIndex }),
            startGame: async () => ({ success: false }),
            notifyRosterChange,
            playerJoined
        });

        const response = await handler({
            params: { gameId: 'g1' },
            request: new Request('http://localhost', {
                method: 'POST',
                body: JSON.stringify({ playerName: 'Joiner' })
            }),
            platform: {}
        });

        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({
            error: 'Joined but failed to start the full game. The seat was released — try again.'
        });
        expect(removePlayerFromGame).toHaveBeenCalledWith('g1', 1);
        expect(playerJoined).not.toHaveBeenCalled();
        expect(notifyRosterChange).not.toHaveBeenCalled();
        expect(game.players).toEqual([{ slotIndex: 0, name: 'Host' }]);
    });
});
