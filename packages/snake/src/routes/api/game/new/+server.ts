import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, type GameRecord } from '$lib/server/storage/GameStorage';
import type { Player, PlayerSlot, GameSettings } from '$lib/game/entities/gameTypes';
import { generateGameId, createPlayer, handleApiError } from '$lib/server/api-utils';
import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import { logger, findDuplicatePlayerName } from 'multiplayer-framework/shared';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { createInitialState } from '$lib/game/state/SnakeStateFactory';
import { clampGameSettings } from '$lib/game/settings/resolveSettings';
import { requirePlatform } from 'multiplayer-framework/server';
import { resolvePlayMode, type SnakePlayMode } from '$lib/game/playMode';

interface CreateGameRequest {
    playerName?: string;
    gameType?: string;
    playerSlots?: PlayerSlot[];
    settings?: Partial<GameSettings>;
}

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        const body = (await request.json()) as CreateGameRequest;
        const { playerName } = body;

        if (!playerName?.trim()) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const gameRecord = createGameRecord({ ...body, playerName: playerName.trim() });
        const gameStorage = GameStorage.create(requirePlatform(platform));
        await gameStorage.saveGame(gameRecord);

        if (gameRecord.status === 'PENDING') {
            try {
                await WebSocketNotifications.lobbyGameCreated(gameRecord);
            } catch (err) {
                logger.warn('Failed to notify lobby:', err);
            }
        }

        const creatorPlayer = gameRecord.players.find(p => p.name === playerName.trim() && !p.isAI);
        if (!creatorPlayer) {
            throw new Error('Creator player not found');
        }

        return json({
            gameId: gameRecord.gameId,
            status: gameRecord.status,
            playMode: gameRecord.playMode,
            player: creatorPlayer,
            playerSlotIndex: creatorPlayer.slotIndex,
            message: `Game created successfully as ${gameRecord.status}`
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};

function createGameRecord(body: CreateGameRequest & { playerName: string }): GameRecord {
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

    for (let i = 0; i < players.length; i++) {
        const duplicate = findDuplicatePlayerName(
            players[i]!.name,
            players.slice(0, i) as { name: string }[]
        );
        if (duplicate) {
            throw new Error(`Duplicate player name: "${players[i]!.name}"`);
        }
    }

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
                      playerSlots:
                          playerSlots.length > 0 ? playerSlots : createDefaultSlots(players),
                      settings: gameSettings
                  }
                : undefined
    };
}

function createDefaultSlots(players: Player[]): PlayerSlot[] {
    return players.map(p => ({
        slotIndex: p.slotIndex,
        type: p.isAI ? 'AI' : 'Set',
        name: p.name,
        difficulty: p.difficulty
    }));
}

function determineGameAttributes(
    gameType: string,
    playerSlots: PlayerSlot[],
    playerName: string,
    players: Player[]
): { gameStatus: 'PENDING' | 'ACTIVE'; finalGameType: 'MULTIPLAYER' | 'AI'; playMode: SnakePlayMode } {
    const resolvedType: 'MULTIPLAYER' | 'AI' = gameType === 'AI' ? 'AI' : 'MULTIPLAYER';

    if (playerSlots.length > 0) {
        const activeSlots = playerSlots.filter(s => s.type !== 'Disabled');
        if (activeSlots.length < SNAKE_CONSTANTS.MIN_PLAYERS) {
            throw new Error(`At least ${SNAKE_CONSTANTS.MIN_PLAYERS} player is required`);
        }
        if (activeSlots.length > SNAKE_CONSTANTS.MAX_PLAYERS) {
            throw new Error(`At most ${SNAKE_CONSTANTS.MAX_PLAYERS} players are allowed`);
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
            players.unshift(createPlayer(playerName, 0, false));
        }

        const hasOpen = playerSlots.some(s => s.type === 'Open');
        const onlyHumansAndAi = !hasOpen;
        if (onlyHumansAndAi && players.length >= SNAKE_CONSTANTS.MIN_PLAYERS) {
            return {
                gameStatus: 'ACTIVE',
                finalGameType: resolvedType,
                playMode: resolvePlayMode(players)
            };
        }
        return { gameStatus: 'PENDING', finalGameType: resolvedType, playMode: 'room' };
    }

    players.push(createPlayer(playerName, 0, false));
    return { gameStatus: 'PENDING', finalGameType: resolvedType, playMode: 'room' };
}
