import type { GameRecord } from '#lib/server/storage/GameStorage.js';
import type { Player, PlayerSlot, GameSettings, ScorchedEarthFade, MatchMode } from '#lib/game/entities/gameTypes.js';
import { ApiError, createPlayer, generateGameId } from '#lib/server/api-utils.js';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { findDuplicatePlayerName } from 'multiplayer-framework/shared';
import { createInitialState } from '#lib/game/state/WarfrontStateFactory.js';
import { ARENA_IDS, DEFAULT_ARENA_ID, type ArenaId } from '#lib/game/maps/arenaDefs.js';
import { resolveMatchMode, resolveSlotTeamId, validateTeamSetup } from '#lib/game/teams/teams.js';
import { resolvePlayMode } from '#lib/game/playMode.js';

const SCORCHED_EARTH_FADE_OPTIONS: readonly ScorchedEarthFade[] =
    WARFRONT_CONSTANTS.CONFIG.SCORCHED_EARTH_FADE.options;

export interface CreateGameRequest {
    playerName?: string;
    gameType?: string;
    playerSlots?: PlayerSlot[];
    settings?: Partial<GameSettings>;
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

export function normalizeGameSettings(settings: Partial<GameSettings> = {}): GameSettings {
    const arenaId = settings.arenaId ?? DEFAULT_ARENA_ID;
    if (!ARENA_IDS.includes(arenaId as ArenaId)) {
        throw new ApiError(`Unknown arena: ${arenaId}`);
    }

    const speedCfg = WARFRONT_CONSTANTS.CONFIG.GAME_SPEED;
    const capCfg = WARFRONT_CONSTANTS.CONFIG.UNIT_CAP;
    const gameSpeed = clamp(
        settings.gameSpeed ?? speedCfg.default,
        speedCfg.min,
        speedCfg.max
    );
    const unitCap = clamp(settings.unitCap ?? capCfg.default, capCfg.min, capCfg.max);

    const fadeCfg = WARFRONT_CONSTANTS.CONFIG.SCORCHED_EARTH_FADE;
    const scorchedEarthFade = settings.scorchedEarthFade ?? fadeCfg.default;
    if (!SCORCHED_EARTH_FADE_OPTIONS.includes(scorchedEarthFade)) {
        throw new ApiError(`Unknown scorched earth fade: ${scorchedEarthFade}`);
    }

    const matchMode: MatchMode = resolveMatchMode(settings.matchMode);

    return {
        arenaId: arenaId as ArenaId,
        fogOfWar: settings.fogOfWar ?? true,
        gameSpeed,
        unitCap,
        scorchedEarthFade,
        matchMode
    };
}

export function createDefaultSlots(players: Player[], includeOpen = false): PlayerSlot[] {
    const slots: PlayerSlot[] = players.map(p => ({
        slotIndex: p.slotIndex,
        type: p.isAI ? 'AI' : 'Set',
        name: p.name,
        difficulty: p.difficulty,
        teamId: p.teamId
    }));

    if (includeOpen && slots.length < WARFRONT_CONSTANTS.MIN_PLAYERS) {
        for (let i = slots.length; i < WARFRONT_CONSTANTS.MIN_PLAYERS; i++) {
            slots.push({ slotIndex: i, type: 'Open', teamId: i });
        }
    }

    return slots;
}

function assertNoDuplicateNames(players: Player[]): void {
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

function playerFromSlot(
    name: string,
    slot: PlayerSlot,
    isAI: boolean,
    matchMode: MatchMode | undefined,
    difficulty?: Player['difficulty']
): Player {
    return createPlayer(
        name,
        slot.slotIndex,
        isAI,
        difficulty,
        resolveSlotTeamId(slot, matchMode),
        slot.spawnIndex
    );
}

function fillPlayersFromSlots(
    playerSlots: PlayerSlot[],
    playerName: string,
    players: Player[],
    matchMode: MatchMode | undefined
): { gameStatus: 'PENDING' | 'ACTIVE'; finalGameType: 'MULTIPLAYER' | 'AI' } {
    const activeSlots = playerSlots.filter(slot => slot.type !== 'Disabled');
    if (activeSlots.length < WARFRONT_CONSTANTS.MIN_PLAYERS) {
        throw new ApiError(`At least ${WARFRONT_CONSTANTS.MIN_PLAYERS} players are required`);
    }
    if (activeSlots.length > WARFRONT_CONSTANTS.MAX_PLAYERS) {
        throw new ApiError(`At most ${WARFRONT_CONSTANTS.MAX_PLAYERS} players are allowed`);
    }

    const teamError = validateTeamSetup(activeSlots, matchMode);
    if (teamError) throw new ApiError(teamError);

    const hasOpenSlots = activeSlots.some(slot => slot.type === 'Open');
    const gameStatus: 'PENDING' | 'ACTIVE' = hasOpenSlots ? 'PENDING' : 'ACTIVE';
    const finalGameType: 'MULTIPLAYER' | 'AI' = activeSlots.some(slot => slot.type === 'AI')
        ? 'AI'
        : 'MULTIPLAYER';

    let creatorAdded = false;
    for (const slot of activeSlots) {
        if (slot.type === 'Set') {
            const name = !creatorAdded ? playerName.trim() : slot.name || `Player ${slot.slotIndex + 1}`;
            players.push(playerFromSlot(name, slot, false, matchMode));
            creatorAdded = true;
        } else if (slot.type === 'AI' && !hasOpenSlots) {
            players.push(
                playerFromSlot(
                    slot.name || `AI ${slot.slotIndex + 1}`,
                    slot,
                    true,
                    matchMode,
                    slot.difficulty || 'weak'
                )
            );
        }
    }

    if (!creatorAdded) {
        const openSlot = activeSlots.find(slot => slot.type === 'Open');
        if (!openSlot) {
            throw new ApiError('No open slot available for the creator');
        }
        players.push(playerFromSlot(playerName.trim(), openSlot, false, matchMode));
    }

    return { gameStatus, finalGameType };
}

export function determineGameAttributes(
    gameType: string,
    playerSlots: PlayerSlot[],
    playerName: string,
    players: Player[],
    matchMode?: MatchMode
): { gameStatus: 'PENDING' | 'ACTIVE'; finalGameType: 'MULTIPLAYER' | 'AI' } {
    if (gameType === 'MULTIPLAYER') {
        if (playerSlots.length === 0) {
            players.push(createPlayer(playerName.trim(), 0, false));
            return { gameStatus: 'PENDING', finalGameType: 'MULTIPLAYER' };
        }
        return fillPlayersFromSlots(playerSlots, playerName, players, matchMode);
    }

    players.push(createPlayer(playerName.trim(), 0, false));
    players.push(createPlayer('AI Player', 1, true, 'weak'));
    return { gameStatus: 'ACTIVE', finalGameType: 'AI' };
}

export function createGameRecord(body: CreateGameRequest & { playerName: string }): GameRecord {
    const { playerName, gameType = 'MULTIPLAYER', playerSlots = [], settings = {} } = body;
    const gameId = generateGameId();
    const gameSettings = normalizeGameSettings(settings);

    const players: Player[] = [];
    const { gameStatus, finalGameType } = determineGameAttributes(
        gameType,
        playerSlots,
        playerName,
        players,
        gameSettings.matchMode
    );

    assertNoDuplicateNames(players);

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
        playMode: gameStatus === 'ACTIVE' ? resolvePlayMode(players) : undefined,
        pendingConfiguration:
            gameStatus === 'PENDING'
                ? {
                      playerSlots: playerSlots.length > 0 ? playerSlots : createDefaultSlots(players, true),
                      settings: gameSettings
                  }
                : undefined
    };
}
