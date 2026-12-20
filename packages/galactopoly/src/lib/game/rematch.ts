import type { GameRecord, Player, PlayerSlot, GameSettings } from '#lib/game/entities/gameTypes.js';
import { GalactopolyGameStateFactory } from '#lib/game/state/GalactopolyGameStateFactory.js';
import { normalizeGameSettings } from '#lib/game/utils/normalizeGameSettings.js';
import { createPlayerWithConfig, getPlayerConfig } from '#lib/game/constants/playerConfigs.js';
import {
    isSeatedPlayer,
    markRematchArrival as markSharedRematchArrival,
    openAbsentHumanRematchSlots,
    seatedPlayersForRematchCreate,
    shouldAutoStartRematch,
    type MarkRematchArrivalResult
} from 'multiplayer-framework/shared';

export { isSeatedPlayer, namedHumanSeatIndexes as namedSeatIndexes } from 'multiplayer-framework/shared';

function settingsFromSource(source: GameRecord): GameSettings {
    return normalizeGameSettings(source.pendingConfiguration?.settings ?? source.gameState?.settings);
}

function slotsFromPlayers(players: Player[]): PlayerSlot[] {
    return players.map(p => {
        const config = getPlayerConfig(p.slotIndex);
        return {
            slotIndex: p.slotIndex,
            type: p.isAI ? 'AI' : 'Set',
            name: p.name,
            defaultName: config.defaultName,
            customName: p.isAI ? undefined : p.name,
            difficulty: p.difficulty
        };
    });
}

function fillOpenSlotsWithAI(game: GameRecord): void {
    const slots = game.pendingConfiguration?.playerSlots ?? [];
    for (const slot of slots) {
        if (slot.type !== 'Open') continue;
        if (game.players.some(p => p.slotIndex === slot.slotIndex)) continue;
        const config = getPlayerConfig(slot.slotIndex);
        game.players.push(createPlayerWithConfig(config.defaultName, slot.slotIndex, true, slot.difficulty));
        slot.type = 'AI';
        slot.name = config.defaultName;
    }
}

export function activateGalactopolyRematch(game: GameRecord, now = Date.now()): void {
    if (game.status !== 'PENDING' || !game.pendingConfiguration) return;
    fillOpenSlotsWithAI(game);
    const settings = settingsFromSource(game);
    const gameState = GalactopolyGameStateFactory.createInitialState(
        game.gameId,
        game.pendingConfiguration.playerSlots,
        settings,
        `seed-${game.gameId}`,
        game.players
    );
    game.status = 'ACTIVE';
    game.gameState = gameState.toJSON();
    game.players = gameState.players ?? game.players;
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
    const playerSlots = openAbsentHumanRematchSlots(slotsFromPlayers(source.players), initiatorSlotIndex);
    const players = seatedPlayersForRematchCreate(source.players, initiatorSlotIndex).map(p => ({ ...p }));

    const game: GameRecord = {
        gameId: newGameId,
        status: 'PENDING',
        players,
        createdAt: now,
        lastUpdateAt: now,
        gameType: source.gameType,
        pendingConfiguration: { playerSlots, settings },
        rematchArrivedSlots: []
    };

    if (shouldAutoStartRematch(game)) {
        activateGalactopolyRematch(game, now);
    }

    return game;
}

export function markRematchArrival(
    game: GameRecord,
    slotIndex: number,
    now = Date.now()
): { started: boolean; alreadyArrived: boolean } {
    const result: MarkRematchArrivalResult = markSharedRematchArrival(game, slotIndex, now);
    if (result.allArrived && game.status === 'PENDING') {
        activateGalactopolyRematch(game, now);
        return { started: true, alreadyArrived: result.alreadyArrived };
    }
    return { started: false, alreadyArrived: result.alreadyArrived };
}
