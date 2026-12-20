import type {
    Company,
    GameConfiguration,
    GameRecord,
    PlayerRecord,
    PlayerSetup,
    PlayerSlot
} from '#lib/game/types.js';
import { getById, valuesOf } from '#lib/game/utils/mapOrRecord.js';
import {
    ensurePlayerSetups,
    fillUnfilledOpenSlotsWithEasyAi,
    initializeGameForStart,
    prepareActiveSlots
} from '#lib/server/game/lifecycle/gameStartHelpers.js';
import {
    isSeatedPlayer as isSharedSeatedPlayer,
    markRematchArrival as markSharedRematchArrival,
    openAbsentHumanRematchSlots,
    seatedPlayersForRematchCreate,
    shouldAutoStartRematch,
    type MarkRematchArrivalResult,
    type RematchGameRecordLike,
    type RematchGameWithPending
} from 'multiplayer-framework/shared';

export { namedHumanSeatIndexes as namedSeatIndexes } from 'multiplayer-framework/shared';

function asRematchGame(game: GameRecord): GameRecord & RematchGameWithPending & RematchGameRecordLike {
    game.players = seatedPlayers(game);
    return game as GameRecord & RematchGameWithPending & RematchGameRecordLike;
}

export function isSeatedPlayer(game: GameRecord, slotIndex: number): boolean {
    return isSharedSeatedPlayer(asRematchGame(game), slotIndex);
}

function slotIndexOf(player: PlayerRecord, fallback: number): number {
    return typeof player.slotIndex === 'number' ? player.slotIndex : fallback;
}

function seatedPlayers(source: GameRecord): Array<PlayerRecord & { slotIndex: number }> {
    return source.players.map((p, i) => ({ ...p, slotIndex: slotIndexOf(p, i) }));
}

function companyForPlayer(source: GameRecord, player: PlayerRecord): Company | undefined {
    const companies = source.gameState?.companies;
    if (!companies) return undefined;
    if (player.companyId) {
        const byId = getById(companies, player.companyId);
        if (byId) return byId;
    }
    return valuesOf(companies).find(c => c.founderId === player.playerId);
}

function settingsFromSource(source: GameRecord): GameConfiguration {
    const settings = source.pendingConfiguration?.settings ?? source.gameState?.config;
    if (!settings) {
        throw new Error('Rematch source is missing game configuration');
    }
    return { ...settings };
}

function slotsFromPlayers(players: Array<PlayerRecord & { slotIndex: number }>): PlayerSlot[] {
    return players.map(p => ({
        slotIndex: p.slotIndex,
        type: p.isAI ? 'AI' : 'Set',
        name: p.name,
        customName: p.isAI ? undefined : p.name
    }));
}

function setupsFromSource(source: GameRecord): Map<number, PlayerSetup> {
    const setups = new Map<number, PlayerSetup>();
    const startingTier = settingsFromSource(source).startingTier;
    for (const player of seatedPlayers(source)) {
        const existing = source.playerSetups?.get(player.slotIndex);
        if (existing) {
            setups.set(player.slotIndex, { ...existing });
            continue;
        }
        const company = companyForPlayer(source, player);
        if (!company) continue;
        setups.set(player.slotIndex, {
            companyName: company.name,
            industry: company.industry,
            location: company.location,
            startingTier
        });
    }
    return setups;
}

export function activateSingularityRematch(game: GameRecord, now = Date.now()): void {
    if (game.status !== 'PENDING' || !game.pendingConfiguration) return;
    fillUnfilledOpenSlotsWithEasyAi(game);
    const activeSlots = prepareActiveSlots(game);
    const playerSetups = ensurePlayerSetups(game.players, game.playerSetups, activeSlots);
    initializeGameForStart(game, activeSlots, playerSetups);
    game.lastUpdateAt = now;
    delete game.rematchArrivedSlots;
}

export function createRematchRecord(
    source: GameRecord,
    newGameId: string,
    now = Date.now(),
    initiatorSlotIndex = 0
): GameRecord {
    const settings = settingsFromSource(source);
    const sourcePlayers = seatedPlayers(source);
    const playerSlots = openAbsentHumanRematchSlots(slotsFromPlayers(sourcePlayers), initiatorSlotIndex);
    const players = seatedPlayersForRematchCreate(sourcePlayers, initiatorSlotIndex).map(p => ({ ...p }));
    const playerSetups = setupsFromSource(source);

    const game: GameRecord = {
        gameId: newGameId,
        status: 'PENDING',
        players,
        gameState: null,
        createdAt: now,
        lastUpdateAt: now,
        gameType: source.gameType,
        pendingConfiguration: { playerSlots, settings },
        playerSetups,
        rematchArrivedSlots: []
    };

    if (shouldAutoStartRematch(asRematchGame(game))) {
        activateSingularityRematch(game, now);
    }

    return game;
}

export function markRematchArrival(
    game: GameRecord,
    slotIndex: number,
    now = Date.now()
): { started: boolean; alreadyArrived: boolean } {
    const result: MarkRematchArrivalResult = markSharedRematchArrival(asRematchGame(game), slotIndex, now);
    if (result.allArrived && game.status === 'PENDING') {
        activateSingularityRematch(game, now);
        return { started: true, alreadyArrived: result.alreadyArrived };
    }
    return { started: false, alreadyArrived: result.alreadyArrived };
}
