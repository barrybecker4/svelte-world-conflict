import type { GameRecord } from '#lib/server/storage/GameStorage.js';
import { GameState } from '#lib/game/state/GameState.js';
import type { GameStateData } from '#lib/game/state/GameState.js';
import { Region } from '#lib/game/entities/Region.js';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { generateGameId, createPlayer } from '#lib/server/api-utils.js';
import { MapGenerator } from '#lib/game/map/MapGenerator.ts';
import { validateAiDifficulty, defaultGameSettings } from '#lib/game/utils/gameConfigurationUtils.js';
import { logger } from 'multiplayer-framework/shared';

export function createGameRecord(body: any, _platform?: App.Platform): GameRecord {
    const {
        playerName,
        gameType = 'MULTIPLAYER',
        aiDifficulty = 'Nice',
        maxTurns = 10,
        timeLimit = 30,
        playerSlots = [],
        settings,
        selectedMapRegions,
        seed
    } = body;

    if (!playerName?.trim()) {
        throw new Error('Player name is required');
    }

    const gameId = generateGameId();
    const players: Player[] = [];
    const difficulty = validateAiDifficulty(settings?.aiDifficulty || aiDifficulty, defaultGameSettings.aiDifficulty);
    const { gameStatus, finalGameType } = determineGameAttributes(
        gameType,
        playerSlots,
        playerName,
        players,
        difficulty
    );

    const regions = calculateRegions(selectedMapRegions, settings, countSeats(playerSlots, players));
    const rngSeed = seed || `${gameId}-${Date.now()}`;
    const finalMaxTurns = settings?.maxTurns ?? maxTurns;

    let initialGameState: GameState | Record<string, unknown>;
    if (gameStatus === 'ACTIVE') {
        initialGameState = GameState.createInitialState(
            gameId,
            players,
            regions,
            finalMaxTurns,
            timeLimit,
            difficulty,
            seed
        );
    } else {
        initialGameState = {
            gameId,
            regions,
            players,
            currentPlayerSlot: 0,
            turnNumber: 0,
            maxTurns: finalMaxTurns,
            moveTimeLimit: timeLimit,
            aiDifficulty: difficulty,
            gamePhase: 'SETUP',
            rngSeed
        };
    }

    let worldConflictState: GameStateData;
    if (gameStatus === 'ACTIVE') {
        try {
            worldConflictState = (initialGameState as GameState).toJSON();
        } catch (error) {
            logger.error('Error calling toJSON() on GameState:', error);
            worldConflictState = {
                id: 0,
                gameId,
                turnNumber: 0,
                currentPlayerSlot: 0,
                movesRemaining: 0,
                ownersByRegion: {},
                templesByRegion: {},
                soldiersByRegion: {},
                faithByPlayer: {},
                regions: regions.map(r => (r.toJSON ? r.toJSON() : r)) as GameStateData['regions'],
                players: players.map(p => ({ ...p })),
                maxTurns: finalMaxTurns,
                moveTimeLimit: timeLimit,
                aiDifficulty: difficulty,
                rngSeed
            };
        }
    } else {
        worldConflictState = initialGameState as unknown as GameStateData;
    }

    if (!worldConflictState) {
        worldConflictState = {
            id: 0,
            gameId,
            turnNumber: 0,
            currentPlayerSlot: 0,
            movesRemaining: 0,
            ownersByRegion: {},
            templesByRegion: {},
            soldiersByRegion: {},
            faithByPlayer: {},
            regions: [],
            players: [],
            rngSeed
        };
    }

    return {
        gameId,
        status: gameStatus,
        players: players.map(p => ({
            slotIndex: p.slotIndex,
            name: p.name,
            color: p.color,
            isAI: p.isAI
        })),
        worldConflictState,
        createdAt: Date.now(),
        lastMoveAt: Date.now(),
        currentPlayerSlot: 0,
        gameType: finalGameType,
        pendingConfiguration:
            gameStatus === 'PENDING' && playerSlots.length > 0
                ? {
                      playerSlots,
                      settings: {
                          mapSize: settings?.mapSize || 'Medium',
                          aiDifficulty: difficulty,
                          maxTurns: maxTurns,
                          timeLimit: timeLimit
                      }
                  }
                : undefined
    };
}

/** Seats that will hold a player once the game starts (open slots fill on join). */
function countSeats(playerSlots: any[] | undefined, players: Player[]): number {
    const seats = playerSlots?.filter((slot: any) => slot.type !== 'Off').length ?? 0;
    return Math.max(seats, players.length, 2);
}

function calculateRegions(selectedMapRegions: any, settings: any, playerCount: number): Region[] {
    if (selectedMapRegions && selectedMapRegions.length > 0) {
        return selectedMapRegions.map((regionData: any) => new Region(regionData));
    }
    const mapSize = settings?.mapSize || 'Medium';
    const mapGenerator = new MapGenerator(800, 600);
    return mapGenerator.generateMap({
        size: mapSize as 'Small' | 'Medium' | 'Large',
        playerCount
    });
}

function determineGameAttributes(
    gameType: string,
    playerSlots: any[],
    playerName: string,
    players: Player[],
    aiDifficulty: string
): {
    hasOpenSlots: boolean;
    gameStatus: 'PENDING' | 'ACTIVE';
    finalGameType: 'MULTIPLAYER' | 'AI';
} {
    let hasOpenSlots = false;
    let gameStatus: 'PENDING' | 'ACTIVE' = 'ACTIVE';
    let finalGameType: 'MULTIPLAYER' | 'AI' = 'AI';

    if (gameType === 'MULTIPLAYER') {
        if (playerSlots.length === 0) {
            const creatorPlayer = createPlayer(playerName.trim(), 0, false);
            players.push(creatorPlayer);
            gameStatus = 'PENDING';
            finalGameType = 'MULTIPLAYER';
        } else {
            const activeSlots = playerSlots.filter((slot: any) => slot.type !== 'Off');
            if (activeSlots.length < 2) {
                throw new Error('At least 2 players are required');
            }
            hasOpenSlots = activeSlots.some((slot: any) => slot.type === 'Open');
            if (hasOpenSlots) {
                gameStatus = 'PENDING';
                finalGameType = 'MULTIPLAYER';
            } else {
                gameStatus = 'ACTIVE';
                finalGameType = 'AI';
            }

            let creatorAdded = false;
            for (let i = 0; i < activeSlots.length; i++) {
                const slot = activeSlots[i];
                if (slot.type === 'Set') {
                    const playerNameForSlot = !creatorAdded ? playerName.trim() : slot.customName || slot.name;
                    players.push(createPlayer(playerNameForSlot, slot.slotIndex, false));
                    if (!creatorAdded) creatorAdded = true;
                } else if (slot.type === 'Open') {
                    continue;
                } else if (slot.type === 'AI') {
                    const aiName = slot.defaultName || slot.name || `AI Player ${slot.slotIndex + 1}`;
                    players.push(createPlayer(aiName, slot.slotIndex, true, aiDifficulty));
                }
            }
            if (!creatorAdded) {
                logger.warn(`Creator "${playerName}" not added during slot processing, adding to first active slot`);
                const firstSlot = activeSlots[0];
                players.push(createPlayer(playerName.trim(), firstSlot.slotIndex, false));
            }
        }
    } else {
        const humanPlayer = createPlayer(playerName.trim(), 0, false);
        const aiPlayer = createPlayer('AI Player', 1, true, aiDifficulty);
        players.push(humanPlayer, aiPlayer);
        gameStatus = 'ACTIVE';
        finalGameType = 'AI';
    }

    return { hasOpenSlots, gameStatus, finalGameType };
}
