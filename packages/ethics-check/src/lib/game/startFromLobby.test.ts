import { describe, expect, it } from 'vitest';
import { cardsNeededToDeal } from '#lib/core/deal.js';
import { getDilemmaById } from '#lib/core/dilemmaBank.js';
import { PLAYER_COLORS } from './constants';
import { createRematchRecord } from './rematch';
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
        expect(game.ethicsState.hands['0']).toHaveLength(4);
        expect(game.ethicsState.hands['1']).toHaveLength(4);
        expect(game.ethicsState.gameDuration).toBe('normal');
        expect(game.ethicsState.timersEnabled).toBe(false);
        expect(game.ethicsState.timeLimitMs).toBe(60_000);
        expect(game.ethicsState.phaseEndsAt).toBe(0);
    });

    it('keeps pending duration and deals matching hand sizes', () => {
        const game = pendingGame(3, 3);
        game.ethicsState.gameDuration = 'short';
        expect(cardsNeededToDeal(3, 'short')).toBe(9);
        activateGameFromLobby(game, 1_000);
        expect(game.ethicsState.gameDuration).toBe('short');
        expect(game.ethicsState.hands['0']).toHaveLength(3);
        expect(game.ethicsState.hands['1']).toHaveLength(3);
        expect(game.ethicsState.hands['2']).toHaveLength(3);
    });

    it('deals one card each for 12 players on short', () => {
        const game = pendingGame(12, 12);
        game.ethicsState.gameDuration = 'short';
        expect(cardsNeededToDeal(12, 'short')).toBe(12);
        activateGameFromLobby(game, 1_000);
        for (let slot = 0; slot < 12; slot++) {
            expect(game.ethicsState.hands[String(slot)]).toHaveLength(1);
        }
    });

    it('defaults pending games to normal duration', () => {
        expect(createPendingEthicsState().gameDuration).toBe('normal');
        expect(createPendingEthicsState(['everyone'], [], { gameDuration: 'long' }).gameDuration).toBe('long');
    });

    it('carries duration into a rematch', () => {
        const source = pendingGame(3, 3);
        source.status = 'COMPLETED';
        source.ethicsState.gameDuration = 'long';
        source.ethicsState.phase = 'GAME_OVER';
        source.ethicsState.winnerSlot = 0;
        const rematch = createRematchRecord(source, 'rematch-duration', 2_000);
        expect(rematch.ethicsState.gameDuration).toBe('long');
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
