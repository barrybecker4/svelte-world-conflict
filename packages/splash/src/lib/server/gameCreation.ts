import type { GameRecord } from '#lib/server/storage/types.js';
import type { Player, PlayerSlot, GameSettings } from '#lib/game/entities/gameTypes.js';
import { ApiError, createPlayer, generateGameId } from '#lib/server/api/index.js';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { getPlayerDefaultName } from '#lib/game/constants/playerConfigs.js';
import { findDuplicatePlayerName } from 'multiplayer-framework/shared';
import { createInitialState } from '#lib/game/state/SplashStateFactory.js';
import { resolveGameplaySettings } from '#lib/game/state/SplashStateFactory.js';
import { resolvePlayMode, type SplashPlayMode } from '#lib/game/playMode.js';

export interface CreateGameRequest {
    playerName?: string;
    gameType?: string;
    playerSlots?: PlayerSlot[];
    settings?: Partial<GameSettings>;
}

export function createDefaultSlots(players: Player[], includeOpen = false): PlayerSlot[] {
    const slots: PlayerSlot[] = players.map(p => ({
        slotIndex: p.slotIndex,
        type: p.isAI ? 'AI' : 'Set',
        name: p.name,
        difficulty: p.difficulty
    }));

    if (includeOpen && slots.length < SPLASH_CONSTANTS.MIN_PLAYERS) {
        for (let i = slots.length; i < SPLASH_CONSTANTS.MIN_PLAYERS; i++) {
            slots.push({ slotIndex: i, type: 'Open' });
        }
    }

    return slots;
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

export function determineGameAttributes(
    gameType: string,
    playerSlots: PlayerSlot[],
    playerName: string,
    players: Player[]
): { gameStatus: 'PENDING' | 'ACTIVE'; finalGameType: 'MULTIPLAYER' | 'AI'; playMode: SplashPlayMode } {
    let gameStatus: 'PENDING' | 'ACTIVE' = 'ACTIVE';
    let finalGameType: 'MULTIPLAYER' | 'AI' = 'AI';

    if (gameType === 'MULTIPLAYER') {
        if (playerSlots.length === 0) {
            players.push(createPlayer(playerName.trim(), 0, false));
            gameStatus = 'PENDING';
            finalGameType = 'MULTIPLAYER';
        } else {
            const activeSlots = playerSlots.filter(slot => slot.type !== 'Disabled');
            if (activeSlots.length < SPLASH_CONSTANTS.MIN_PLAYERS) {
                throw new ApiError(`At least ${SPLASH_CONSTANTS.MIN_PLAYERS} players are required`);
            }

            const hasOpenSlots = activeSlots.some(slot => slot.type === 'Open');
            gameStatus = hasOpenSlots ? 'PENDING' : 'ACTIVE';
            finalGameType = activeSlots.some(slot => slot.type === 'AI') ? 'AI' : 'MULTIPLAYER';

            let creatorAdded = false;
            for (const slot of activeSlots) {
                if (slot.type === 'Set') {
                    const name = !creatorAdded
                        ? playerName.trim()
                        : slot.name || getPlayerDefaultName(slot.slotIndex);
                    players.push(createPlayer(name, slot.slotIndex, false));
                    creatorAdded = true;
                } else if (slot.type === 'AI' && !hasOpenSlots) {
                    players.push(
                        createPlayer(
                            slot.name || getPlayerDefaultName(slot.slotIndex),
                            slot.slotIndex,
                            true,
                            slot.difficulty || 'easy'
                        )
                    );
                }
            }

            if (!creatorAdded && activeSlots.length > 0) {
                players.push(createPlayer(playerName.trim(), activeSlots[0]!.slotIndex, false));
            }
        }
    } else {
        players.push(createPlayer(playerName.trim(), 0, false));
        players.push(createPlayer(getPlayerDefaultName(1), 1, true, 'easy'));
        gameStatus = 'ACTIVE';
        finalGameType = 'AI';
    }

    if (gameStatus === 'ACTIVE') {
        return { gameStatus, finalGameType, playMode: resolvePlayMode(players) };
    }
    return { gameStatus, finalGameType, playMode: 'room' };
}

export function createGameRecord(body: CreateGameRequest & { playerName: string }): GameRecord {
    const { playerName, gameType = 'MULTIPLAYER', playerSlots = [], settings = {} } = body;
    const gameId = generateGameId();
    const gameSettings = resolveGameplaySettings(settings);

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
                      playerSlots: playerSlots.length > 0 ? playerSlots : createDefaultSlots(players, true),
                      settings: gameSettings
                  }
                : undefined
    };
}
