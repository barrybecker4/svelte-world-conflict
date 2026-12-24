import { describe, expect, it } from 'vitest';
import { getDilemmaById } from '#lib/core/dilemmaBank.js';
import { PLAYER_COLORS } from './constants';
import { activateGameFromLobby, canHostStart, createPendingEthicsState } from './startFromLobby';
import type { GameRecord, Player } from './types';

function pendingGame(namedCount: number, maxPlayers = namedCount): GameRecord {
    const players: Player[] = Array.from({ length: maxPlayers }, (_, i) => ({
        slotIndex: i,
        name: i < namedCount ? `Player ${i}` : '',
        color: PLAYER_COLORS[i % PLAYER_COLORS.length]!,
        isAI: false
    }));
    return {
        gameId: 'lobby-test',
        status: 'PENDING',
        hostSlotIndex: 0,
        players,
        maxPlayers,
        ethicsState: createPendingEthicsState(['everyone', 'teen'], []),
        createdAt: 1,
        lastMoveAt: 1,
        lastUpdateAt: 1
    };
}

describe('startFromLobby judge mode', () => {
    it('allows the host to start with two named humans', () => {
        const game = pendingGame(2, 4);
        expect(canHostStart(game)).toBe(true);
        activateGameFromLobby(game, 1_000);
        expect(game.status).toBe('ACTIVE');
        expect(game.players).toHaveLength(2);
        expect(game.ethicsState.judgeMode).toBe(true);
        expect(game.ethicsState.hands['0']).toHaveLength(5);
        expect(game.ethicsState.hands['1']).toHaveLength(5);
        expect(game.ethicsState.timersEnabled).toBe(false);
        expect(game.ethicsState.timeLimitMs).toBe(60_000);
        expect(game.ethicsState.phaseEndsAt).toBe(0);
    });

    it('starts timed when the lobby enabled timers', () => {
        const game = pendingGame(2, 2);
        game.ethicsState.timersEnabled = true;
        game.ethicsState.timeLimitMs = 180_000;
        activateGameFromLobby(game, 1_000);
        expect(game.ethicsState.timersEnabled).toBe(true);
        expect(game.ethicsState.phaseEndsAt).toBe(181_000);
    });

    it('starts untimed when the lobby disabled timers', () => {
        const game = pendingGame(2, 2);
        game.ethicsState.timersEnabled = false;
        game.ethicsState.timeLimitMs = 180_000;
        activateGameFromLobby(game, 1_000);
        expect(game.ethicsState.timersEnabled).toBe(false);
        expect(game.ethicsState.phaseEndsAt).toBe(0);
    });

    it('does not enable judge mode for three or more humans', () => {
        const game = pendingGame(3);
        activateGameFromLobby(game, 1_000);
        expect(game.ethicsState.judgeMode).toBe(false);
        expect(game.players).toHaveLength(3);
    });

    it('rejects fewer than two named humans', () => {
        const game = pendingGame(1, 2);
        expect(canHostStart(game)).toBe(false);
        expect(() => activateGameFromLobby(game, 1_000)).toThrow(/Need at least 2 players/);
    });

    it('defaults pending games to everyone, teen, and mature', () => {
        expect(createPendingEthicsState().ratingFilter).toEqual(['everyone', 'teen', 'mature']);
    });

    it('deals only the selected ratings', () => {
        const game = pendingGame(2, 2);
        game.ethicsState.ratingFilter = ['everyone'];
        activateGameFromLobby(game, 1_000);
        const ids = [...Object.values(game.ethicsState.hands).flat(), ...game.ethicsState.dilemmaDeck];
        expect(ids.length).toBeGreaterThan(0);
        expect(ids.every(id => getDilemmaById(id)?.rating === 'everyone')).toBe(true);
    });

    it('still expands a legacy rating cap when no rating list is stored', () => {
        const game = pendingGame(2, 2);
        game.ethicsState.ratingFilter = undefined as unknown as typeof game.ethicsState.ratingFilter;
        game.ethicsState.ratingCap = 'everyone';
        activateGameFromLobby(game, 1_000);
        const ids = [...Object.values(game.ethicsState.hands).flat(), ...game.ethicsState.dilemmaDeck];
        expect(ids.every(id => getDilemmaById(id)?.rating === 'everyone')).toBe(true);
    });
});
