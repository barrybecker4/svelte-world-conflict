import type { GameRecord } from '#lib/server/storage/types.js';
import type { Player, PlayerSlot, GameSettings } from '#lib/game/entities/gameTypes.js';
import { ApiError, createPlayer, generateGameId } from '#lib/server/api/index.js';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { findDuplicatePlayerName } from 'multiplayer-framework/shared';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import { clampGameSettings } from '#lib/game/settings/resolveSettings.js';
import { resolvePlayMode, type SnakePlayMode } from '#lib/game/playMode.js';

export interface CreateGameRequest {
    playerName?: string;
    gameType?: string;
    playerSlots?: PlayerSlot[];
    settings?: Partial<GameSettings>;
}

export function createDefaultSlots(players: Player[]): PlayerSlot[] {
    return players.map(p => ({
        slotIndex: p.slotIndex,
        type: p.isAI ? 'AI' : 'Set',
        name: p.name,
        difficulty: p.difficulty
    }));
}

function assertUniquePlayerNames(players: Player[]): void {
    for (let i = 0; i < players.length; i++) {
        const duplicate = findDuplicatePlayerName(
            players[i]!.name,
            players.slice(0, i) as { name: string }[]
        );
        if (duplicate) {
            throw new ApiError(`Duplicate player name: "${players[i]!.name}"`);
        }
    }
}

function fillPlayersFromSlots(playerSlots: PlayerSlot[], playerName: string, players: Player[]): void {
    const activeSlots = playerSlots.filter(s => s.type !== 'Disabled');
    if (activeSlots.length < SNAKE_CONSTANTS.MIN_PLAYERS) {
        throw new ApiError(`At least ${SNAKE_CONSTANTS.MIN_PLAYERS} player is required`);
    }
    if (activeSlots.length > SNAKE_CONSTANTS.MAX_PLAYERS) {
        throw new ApiError(`At most ${SNAKE_CONSTANTS.MAX_PLAYERS} players are allowed`);
    }

    for (const slot of playerSlots) {
        if (slot.type === 'Set') {
            players.push(createPlayer(slot.name || playerName, slot.slotIndex, false));
        } else if (slot.type === 'AI') {
            players.push(
                createPlayer(slot.name || `AI ${slot.slotIndex + 1}`, slot.slotIndex, true, slot.difficulty)
            );
        }
    }

    if (!players.some(p => !p.isAI)) {
        throw new ApiError('At least one human player is required');
    }
}

export function determineGameAttributes(
    gameType: string,
    playerSlots: PlayerSlot[],
    playerName: string,
    players: Player[]
): { gameStatus: 'PENDING' | 'ACTIVE'; finalGameType: 'MULTIPLAYER' | 'AI'; playMode: SnakePlayMode } {
    const resolvedType: 'MULTIPLAYER' | 'AI' = gameType === 'AI' ? 'AI' : 'MULTIPLAYER';

    if (playerSlots.length === 0) {
        players.push(createPlayer(playerName, 0, false));
        return { gameStatus: 'PENDING', finalGameType: resolvedType, playMode: 'room' };
    }

    fillPlayersFromSlots(playerSlots, playerName, players);

    const hasOpen = playerSlots.some(s => s.type === 'Open');
    if (!hasOpen && players.length >= SNAKE_CONSTANTS.MIN_PLAYERS) {
        return {
            gameStatus: 'ACTIVE',
            finalGameType: resolvedType,
            playMode: resolvePlayMode(players)
        };
    }

    return { gameStatus: 'PENDING', finalGameType: resolvedType, playMode: 'room' };
}

export function createGameRecord(body: CreateGameRequest & { playerName: string }): GameRecord {
    const { playerName, gameType = 'MULTIPLAYER', playerSlots = [], settings = {} } = body;
    const gameId = generateGameId();
    const gameSettings = clampGameSettings(settings);

    const players: Player[] = [];
    const { gameStatus, finalGameType, playMode } = determineGameAttributes(
        gameType,
        playerSlots,
        playerName,
        players
    );

    assertUniquePlayerNames(players);

    let gameState;
    if (gameStatus === 'ACTIVE') {
        gameState = createInitialState(gameId, players, gameSettings);
    }

    return {
        gameId,
        status: gameStatus,
        players: gameState?.players ?? players,
        gameState,
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        gameType: finalGameType,
        playMode: gameStatus === 'ACTIVE' ? playMode : undefined,
        pendingConfiguration:
            gameStatus === 'PENDING'
                ? {
                      playerSlots: playerSlots.length > 0 ? playerSlots : createDefaultSlots(players),
                      settings: gameSettings
                  }
                : undefined
    };
}
