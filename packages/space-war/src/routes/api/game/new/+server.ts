import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, type GameRecord } from '#lib/server/storage/GameStorage.js';
import {
    DEFAULT_AI_DIFFICULTY,
    type Player,
    type PlayerSlot,
    type GameSettings
} from '#lib/game/entities/gameTypes.js';
import { generateGameId, createPlayer, handleApiError } from '#lib/server/api-utils.js';
import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { logger, findDuplicatePlayerName } from 'multiplayer-framework/shared';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { createInitialState } from '#lib/game/state/SpaceWarStateFactory.js';
import { requirePlatform, recordPlatformPlay } from 'multiplayer-framework/server';
import { resolvePlayMode, type SpaceWarPlayMode } from '#lib/game/playMode.js';

interface CreateGameRequest {
    playerName?: string;
    gameType?: string;
    playerSlots?: PlayerSlot[];
    settings?: Partial<GameSettings>;
}

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const body = (await request.json()) as CreateGameRequest;
        const { playerName } = body;

        if (!playerName?.trim()) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;
        const gameRecord = createGameRecord({ ...body, playerName: playerName.trim() });
        if (creatorUserId) {
            const human = gameRecord.players.find(p => !p.isAI);
            if (human) human.userId = creatorUserId;
        }
        const plat = requirePlatform(platform);
        const gameStorage = GameStorage.create(plat);
        await gameStorage.saveGame(gameRecord);
        void recordPlatformPlay(plat.env?.AUTH_KV, creatorUserId, 'space-war', 'started');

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
            roomCode: gameRecord.roomCode,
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

    const gameSettings: GameSettings = {
        planetCount: settings.planetCount ?? SPACE_WAR_CONSTANTS.CONFIG.PLANET_COUNT.default,
        worldWidth: settings.worldWidth ?? SPACE_WAR_CONSTANTS.CONFIG.WORLD_WIDTH.default,
        worldHeight: settings.worldHeight ?? SPACE_WAR_CONSTANTS.CONFIG.WORLD_HEIGHT.default,
        gravityMultiplier: settings.gravityMultiplier ?? SPACE_WAR_CONSTANTS.CONFIG.GRAVITY_MULTIPLIER.default,
        phaserRange: settings.phaserRange ?? SPACE_WAR_CONSTANTS.CONFIG.PHASER_RANGE.default,
        shipMaxSpeed: settings.shipMaxSpeed ?? SPACE_WAR_CONSTANTS.CONFIG.SHIP_MAX_SPEED.default,
        shipThrustAccel: settings.shipThrustAccel ?? SPACE_WAR_CONSTANTS.CONFIG.SHIP_THRUST_ACCEL.default,
        respawnDelaySec: settings.respawnDelaySec ?? SPACE_WAR_CONSTANTS.CONFIG.RESPAWN_DELAY_SEC.default,
        matchMinutes: settings.matchMinutes ?? SPACE_WAR_CONSTANTS.CONFIG.MATCH_MINUTES.default
    };

    const players: Player[] = [];
    const { gameStatus, finalGameType, playMode } = determineGameAttributes(gameType, playerSlots, playerName, players);

    for (let i = 0; i < players.length; i++) {
        const duplicate = findDuplicatePlayerName(players[i]!.name, players.slice(0, i) as { name: string }[]);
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
                      playerSlots: playerSlots.length > 0 ? playerSlots : createDefaultSlots(players, true),
                      settings: gameSettings
                  }
                : undefined
    };
}

function createDefaultSlots(players: Player[], includeOpen = false): PlayerSlot[] {
    const slots: PlayerSlot[] = players.map(p => ({
        slotIndex: p.slotIndex,
        type: p.isAI ? 'AI' : 'Set',
        name: p.name,
        difficulty: p.difficulty
    }));

    if (includeOpen && slots.length < SPACE_WAR_CONSTANTS.MIN_PLAYERS) {
        for (let i = slots.length; i < SPACE_WAR_CONSTANTS.MIN_PLAYERS; i++) {
            slots.push({ slotIndex: i, type: 'Open' });
        }
    }

    return slots;
}

function determineGameAttributes(
    gameType: string,
    playerSlots: PlayerSlot[],
    playerName: string,
    players: Player[]
): { gameStatus: 'PENDING' | 'ACTIVE'; finalGameType: 'MULTIPLAYER' | 'AI'; playMode: SpaceWarPlayMode } {
    let gameStatus: 'PENDING' | 'ACTIVE' = 'ACTIVE';
    let finalGameType: 'MULTIPLAYER' | 'AI' = 'AI';

    if (gameType === 'MULTIPLAYER') {
        if (playerSlots.length === 0) {
            players.push(createPlayer(playerName.trim(), 0, false));
            gameStatus = 'PENDING';
            finalGameType = 'MULTIPLAYER';
        } else {
            const activeSlots = playerSlots.filter(slot => slot.type !== 'Disabled');
            if (activeSlots.length < SPACE_WAR_CONSTANTS.MIN_PLAYERS) {
                throw new Error(`At least ${SPACE_WAR_CONSTANTS.MIN_PLAYERS} players are required`);
            }

            const hasOpenSlots = activeSlots.some(slot => slot.type === 'Open');
            gameStatus = hasOpenSlots ? 'PENDING' : 'ACTIVE';
            finalGameType = activeSlots.some(slot => slot.type === 'AI') ? 'AI' : 'MULTIPLAYER';

            let creatorAdded = false;
            for (const slot of activeSlots) {
                if (slot.type === 'Set') {
                    const name = !creatorAdded ? playerName.trim() : slot.name || `Player ${slot.slotIndex + 1}`;
                    players.push(createPlayer(name, slot.slotIndex, false));
                    creatorAdded = true;
                } else if (slot.type === 'AI' && !hasOpenSlots) {
                    players.push(
                        createPlayer(
                            slot.name || `AI ${slot.slotIndex + 1}`,
                            slot.slotIndex,
                            true,
                            slot.difficulty || DEFAULT_AI_DIFFICULTY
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
        players.push(createPlayer('AI Player', 1, true, DEFAULT_AI_DIFFICULTY));
        gameStatus = 'ACTIVE';
        finalGameType = 'AI';
    }

    if (gameStatus === 'ACTIVE') {
        return { gameStatus, finalGameType, playMode: resolvePlayMode(players) };
    }
    return { gameStatus, finalGameType, playMode: 'room' };
}
