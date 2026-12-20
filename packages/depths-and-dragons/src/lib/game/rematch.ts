import type { CharacterSheet, GameRecord, Player, PlayerSetup } from '@dnd/game-core/types';
import { createLobbyDndState } from '@dnd/game-core/lifecycle/phases';
import {
    isSeatedPlayer,
    markRematchArrival as markSharedRematchArrival,
    type MarkRematchArrivalResult
} from 'multiplayer-framework/shared';

export { isSeatedPlayer, namedHumanSeatIndexes as namedSeatIndexes } from 'multiplayer-framework/shared';

function copyPlayers(source: GameRecord): Player[] {
    return source.players.map(p => ({
        slotIndex: p.slotIndex,
        name: p.name,
        color: p.color,
        ...(p.isAI !== undefined ? { isAI: p.isAI } : {})
    }));
}

function sheetForSlot(source: GameRecord, slotIndex: number): CharacterSheet | undefined {
    const sheets = source.dnd.sheets ?? {};
    const byKey = sheets[String(slotIndex)];
    if (byKey) return byKey;
    return Object.values(sheets).find(sheet => sheet.ownerSlot === slotIndex);
}

function setupFromSheet(player: Player, sheet: CharacterSheet): PlayerSetup | null {
    if (!player.name.trim()) return null;
    return {
        characterName: player.name.trim(),
        race: sheet.race as PlayerSetup['race'],
        charClass: sheet.class as PlayerSetup['charClass'],
        gender: sheet.gender as PlayerSetup['gender']
    };
}

function setupsFromSource(source: GameRecord): Record<string, PlayerSetup> | undefined {
    const setups: Record<string, PlayerSetup> = {};
    for (const player of source.players) {
        const existing = source.playerSetups?.[player.slotIndex];
        if (existing) {
            setups[player.slotIndex] = { ...existing };
            continue;
        }
        const sheet = sheetForSlot(source, player.slotIndex);
        if (!sheet) continue;
        const setup = setupFromSheet(player, sheet);
        if (setup) setups[player.slotIndex] = setup;
    }
    return Object.keys(setups).length > 0 ? setups : undefined;
}

export function createRematchRecord(
    source: GameRecord,
    newGameId: string,
    now = Date.now(),
    _initiatorSlotIndex = 0
): GameRecord {
    const dnd = source.dnd;
    return {
        gameId: newGameId,
        status: 'PENDING',
        hostUserId: source.hostUserId,
        hostEntitled: source.hostEntitled,
        hostSlotIndex: source.hostSlotIndex,
        maxPlayers: source.maxPlayers,
        players: copyPlayers(source),
        dnd: createLobbyDndState(dnd.scenarioId, {
            consistentSceneImages: dnd.consistentSceneImages,
            sceneImageSize: dnd.sceneImageSize,
            difficulty: dnd.difficulty,
            narrativeModel: dnd.narrativeModel,
            narrativeVerbosity: dnd.narrativeVerbosity,
            nearLevelUpStart: dnd.nearLevelUpStart
        }),
        playerSetups: setupsFromSource(source),
        slotClaims: source.slotClaims ? { ...source.slotClaims } : undefined,
        createdAt: now,
        lastUpdateAt: now,
        rematchArrivedSlots: []
    };
}

export function markRematchArrival(
    game: GameRecord,
    slotIndex: number,
    now = Date.now()
): { started: boolean; alreadyArrived: boolean } {
    const result: MarkRematchArrivalResult = markSharedRematchArrival(game, slotIndex, now);
    return { started: false, alreadyArrived: result.alreadyArrived };
}
