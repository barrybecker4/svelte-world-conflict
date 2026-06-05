import type { GameRecord } from '../../types';
import { createUnifiedPartyLayout } from '../../party/partyLayout';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap
} from '../../level/levelState';
import { createStarterSheet } from '../../lifecycle/phases';
import { createNewGameRecord } from '../../lifecycle/initialState';
import { PLAYER_COLORS } from '../../player/limits';

export const sunlessBlueprintScenario = {
    id: 'sunless-citadel',
    useBlueprintLevels: true,
    startingLevelId: 'ravine_approach'
} as import('../../types').Scenario;

export const forgeBlueprintScenario = {
    id: 'forge-of-fury',
    useBlueprintLevels: true,
    startingLevelId: 'stone_tooth_pass'
} as import('../../types').Scenario;

export function ravineGame(startRoomId = 'ravine-stairs', mapVariant = 'a'): GameRecord {
    const game: GameRecord = {
        gameId: 'ravine-fixture',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Bar', color: '#f00' }],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': createStarterSheet(0, 'Bar', 'Fighter', 'Human')
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            party: createUnifiedPartyLayout([0])
        }
    };
    ensureCampaignLevelsState(game, sunlessBlueprintScenario, [0], mapVariant);
    game.dnd.explorationMap!.positions['0'] = startRoomId;
    return game;
}

export function ravineTwoPcGame(startRoomId = 'ravine-stairs'): GameRecord {
    const game = ravineGame(startRoomId);
    game.dnd.sheets['1'] = createStarterSheet(1, 'Withers', 'Rogue', 'Elf', 'Female');
    game.players.push({ slotIndex: 1, name: 'Withers', color: '#0f0' });
    game.dnd.party = createUnifiedPartyLayout([0, 1]);
    ensureCampaignLevelsState(game, sunlessBlueprintScenario, [0, 1], 'a');
    game.dnd.explorationMap!.positions['0'] = startRoomId;
    game.dnd.explorationMap!.positions['1'] = startRoomId;
    return game;
}

export function forgeGameAt(roomId: string, mapVariant = 'a'): GameRecord {
    const game: GameRecord = {
        gameId: 'forge-fixture',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Bar', color: '#f00' }],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'forge-of-fury',
            sheets: { '0': createStarterSheet(0, 'Bar', 'Fighter', 'Human') },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            party: createUnifiedPartyLayout([0])
        }
    };
    ensureCampaignLevelsState(game, forgeBlueprintScenario, [0], mapVariant);
    game.dnd.explorationMap!.positions['0'] = roomId;
    return game;
}

export function citadelEntryGame(): GameRecord {
    const game = ravineGame('entry-chamber');
    ensureCampaignLevelsState(game, sunlessBlueprintScenario, [0], 'a');
    game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
    ensureLevelGenerated(game, sunlessBlueprintScenario, 'citadel_l1', [0], undefined, 'a');
    projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
    return game;
}

export function lobbyGame(maxPlayers = 2): GameRecord {
    return createNewGameRecord('lobby-fixture', 'Host', maxPlayers, PLAYER_COLORS, 'sunless-citadel');
}
