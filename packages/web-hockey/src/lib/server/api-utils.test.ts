import { describe, expect, it, vi } from 'vitest';
import { buildPlayersForStart, createPlayer } from './api-utils';
import { GameStorage, type GameRecord } from './storage/GameStorage';
import { WebSocketNotifications } from './websocket/WebSocketNotifier';
import { POST as join } from '../../routes/api/game/[gameId]/join/+server';

function pendingRecord(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'wh-start',
        status: 'PENDING',
        players: [createPlayer('Host', 0, false)],
        createdAt: 1,
        lastUpdateAt: 1,
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open' },
                { slotIndex: 2, type: 'AI', name: 'Viper', difficulty: 'hard' },
                { slotIndex: 3, type: 'Open' }
            ],
            settings: { tableSize: 4, scoreTo: 7, puckFriction: 'normal' }
        },
        ...overrides
    };
}

it('starts Web Hockey when the last human joins without replacing the configured AI', async () => {
    const game = pendingRecord();
    game.pendingConfiguration!.playerSlots[1] = { slotIndex: 1, type: 'Set', name: 'Sam' };
    game.players.push(createPlayer('Sam', 1, false));
    const storage: GameStorage = Object.create(GameStorage.prototype);
    storage.loadGame = async () => game;
    storage.saveGame = vi.fn();
    vi.spyOn(GameStorage, 'create').mockReturnValue(storage);
    vi.spyOn(WebSocketNotifications, 'playerJoined').mockResolvedValue();
    const notify = vi.spyOn(WebSocketNotifications, 'notifyLobbyRosterChange').mockResolvedValue();
    try {
        const response = await join({
            params: { gameId: game.gameId },
            request: new Request('http://localhost', { method: 'POST', body: JSON.stringify({ playerName: 'Jo' }) }),
            platform: {}
        } as never);
        expect(await response.json()).toMatchObject({ gameStarted: true, player: { slotIndex: 3 } });
        expect(game.status).toBe('ACTIVE');
        expect(game.players[2]).toMatchObject({ isAI: true, difficulty: 'hard' });
        expect(notify).toHaveBeenCalledExactlyOnceWith(game, true);
    } finally {
        vi.restoreAllMocks();
    }
});

describe('buildPlayersForStart', () => {
    it('fills Open seats with medium AI and keeps configured AI difficulty', () => {
        const players = buildPlayersForStart(pendingRecord());
        expect(players.map(p => ({ slot: p.slotIndex, isAI: p.isAI, difficulty: p.difficulty }))).toEqual([
            { slot: 0, isAI: false, difficulty: undefined },
            { slot: 1, isAI: true, difficulty: 'medium' },
            { slot: 2, isAI: true, difficulty: 'hard' },
            { slot: 3, isAI: true, difficulty: 'medium' }
        ]);
    });

    it('does not replace humans who already joined Open seats', () => {
        const record = pendingRecord({
            players: [createPlayer('Host', 0, false), createPlayer('Joiner', 1, false)]
        });
        const players = buildPlayersForStart(record);
        expect(players.filter(p => p.slotIndex === 1)).toHaveLength(1);
        expect(players.find(p => p.slotIndex === 1)).toMatchObject({
            isAI: false,
            name: 'Joiner'
        });
        expect(players.find(p => p.slotIndex === 3)?.difficulty).toBe('medium');
    });
});
