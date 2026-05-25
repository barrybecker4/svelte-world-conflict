import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../types';
import { ensureCampaignLevelsState, ensureLevelGenerated, projectActiveBlueprintMap } from './levelState';

const sunlessScenario = {
    id: 'sunless-citadel',
    useBlueprintLevels: true,
    startingLevelId: 'ravine_approach'
} as import('../types').Scenario;

function useCitadelEntry(game: GameRecord): void {
    ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0]);
    game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
    projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
}

function useCitadelRoom(game: GameRecord, roomId: string): void {
    ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0]);
    game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
    projectActiveBlueprintMap(game, [0], { '0': roomId });
}
import { inferBlueprintMapUpdate } from './inferBlueprintMapUpdate';

function ravineGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'test-game',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'A', color: '#f00' }],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 'sheet-0',
                    ownerSlot: 0,
                    name: 'A',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    ac: 16,
                    abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
                    savingThrows: [],
                    skills: [],
                    inventory: [],
                    spells: [],
                    spellSlots: { byLevel: {} },
                    languages: ['Common'],
                    features: [],
                    conditions: [],
                    xp: 0,
                    gold: 10,
                    notes: ''
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        }
    };
    ensureCampaignLevelsState(
        game,
        { id: 'sunless-citadel', useBlueprintLevels: true, startingLevelId: 'ravine_approach' } as import('../types').Scenario,
        [0]
    );
    return game;
}

describe('inferBlueprintMapUpdate', () => {
    it('moves north from ravine-stairs to collapsed-courtyard', () => {
        const game = ravineGame();
        const update = inferBlueprintMapUpdate({
            game,
            narrative:
                'Bari ventures north along the ravine, twisted trees looming closer. The ravine opens slightly ahead.',
            playerTurns: 'explore north',
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(update?.move?.[0]?.locationId).toBe('collapsed-courtyard');
        expect(update?.reveal?.some((r) => r.roomId === 'collapsed-courtyard')).toBe(true);
    });

    it('detects descend into citadel as level transition', () => {
        const game = ravineGame();
        const update = inferBlueprintMapUpdate({
            game,
            narrative: 'The party descends the worn stairs into the darkness below.',
            playerTurns: '[Barry] We climb down into the citadel.',
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(update?.levelTransition?.toLevelId).toBe('citadel_l1');
        expect(update?.levelTransition?.toRoomId).toBe('entry-chamber');
        expect(update?.move?.[0]?.locationId).toBe('entry-chamber');
    });

    it('ascends to ravine when player says head up the stairs to the surface', () => {
        const game = ravineGame();
        useCitadelRoom(game, 'kobold-lair');

        const update = inferBlueprintMapUpdate({
            game,
            narrative:
                'As Bar heads up the stairs to the surface, the air grows warmer and the caverns fade behind him.',
            playerTurns: 'head up the stairs to the surface',
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(update?.levelTransition?.toLevelId).toBe('ravine_approach');
        expect(update?.levelTransition?.toRoomId).toBe('ravine-stairs');
        expect(update?.move?.[0]?.locationId).toBe('ravine-stairs');
    });

    it('ascends to surface from any citadel room', () => {
        const game = ravineGame();
        useCitadelRoom(game, 'kobold-lair');

        const update = inferBlueprintMapUpdate({
            game,
            narrative: 'The party climbs back up and emerges onto the ravine.',
            playerTurns: '[Barry] We exit the citadel and return to the surface.',
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(update?.levelTransition?.toLevelId).toBe('ravine_approach');
        expect(update?.levelTransition?.toRoomId).toBe('ravine-stairs');
        expect(update?.move?.[0]?.locationId).toBe('ravine-stairs');
    });

    it('does not move north or south from entry-chamber when only east/west exits exist', () => {
        const game = ravineGame();
        useCitadelEntry(game);

        for (const dir of ['north', 'south'] as const) {
            const update = inferBlueprintMapUpdate({
                game,
                narrative: `Bar looks ${dir} but the chamber only offers east and west passages.`,
                playerTurns: `[Barry] go ${dir}`,
                witnessingSlots: [0],
                sheets: game.dnd.sheets
            });
            expect(update).toBeUndefined();
        }
    });

    it('does not route east through passage into the southern corridor room', () => {
        const game = ravineGame();
        useCitadelRoom(game, 'goblin-hall');

        const update = inferBlueprintMapUpdate({
            game,
            narrative:
                'Bar steps toward the east wall but only the southern passage leads back down the trapped corridor.',
            playerTurns: '[Barry] go east through the passage',
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(update?.move?.[0]?.locationId).not.toBe('trapped-corridor');
        expect(update?.move?.[0]?.locationId).not.toBe('entry-chamber');
    });

    it('moves east from entry-chamber to kobold-lair', () => {
        const game = ravineGame();
        useCitadelEntry(game);

        const update = inferBlueprintMapUpdate({
            game,
            narrative: 'Bar heads east through the passage into the kobold lair.',
            playerTurns: '[Barry] head east through the passage',
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(update?.move?.[0]?.locationId).toBe('kobold-lair');
        expect(update?.reveal?.some((r) => r.roomId === 'kobold-lair')).toBe(true);
    });

    it('enters trapped corridor when heading through the south passage from entry', () => {
        const game = ravineGame();
        useCitadelEntry(game);

        const update = inferBlueprintMapUpdate({
            game,
            narrative:
                'Bar heads through the passage in the south, the narrow stone corridor stretching ahead.',
            playerTurns: '[Barry] head through the passage in the south',
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(update?.move?.[0]?.locationId).toBe('trapped-corridor');
        expect(update?.reveal?.some((r) => r.roomId === 'trapped-corridor')).toBe(true);
    });

    it('does not return to ravine when heading west while narrative mentions the grove', () => {
        const game = ravineGame();
        useCitadelEntry(game);

        const update = inferBlueprintMapUpdate({
            game,
            narrative:
                'The twisted grove feels far above as you press west into a narrow trapped corridor.',
            playerTurns: '[Barry] head west',
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(update?.levelTransition).toBeUndefined();
        expect(update?.move?.[0]?.locationId).toBe('trapped-corridor');
    });

    it('moves east from ravine-stairs into twisted-grove along the ravine rim', () => {
        const game = ravineGame();
        game.dnd.explorationMap!.positions['0'] = 'ravine-stairs';
        const update = inferBlueprintMapUpdate({
            game,
            narrative: 'You pick your way east along the ravine rim toward the twisted trees.',
            playerTurns: '[Barry] go east',
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(update?.move?.[0]?.locationId).toBe('twisted-grove');
        expect(update?.reveal?.some((r) => r.roomId === 'twisted-grove')).toBe(true);
    });

    it('moves to twisted-grove when narrative mentions the gnarled tree', () => {
        const game = ravineGame();
        game.dnd.explorationMap!.positions['0'] = 'ravine-stairs';
        const update = inferBlueprintMapUpdate({
            game,
            narrative:
                'As Bar ventures eastward along the ravine, the massive gnarled tree comes into view.',
            playerTurns: '[Bar] explore to the east',
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(update?.move?.[0]?.locationId).toBe('twisted-grove');
        expect(update?.reveal?.some((r) => r.roomId === 'twisted-grove')).toBe(true);
    });

    it('returns to ravine-stairs from twisted-grove when player goes back to the start', () => {
        const game = ravineGame();
        game.dnd.explorationMap!.positions['0'] = 'twisted-grove';
        const update = inferBlueprintMapUpdate({
            game,
            narrative: 'Bar retraces his steps back to the ravine stairs where the adventure began.',
            playerTurns: '[Bar] return to the start',
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(update?.move?.[0]?.locationId).toBe('ravine-stairs');
        expect(update?.reveal?.some((r) => r.roomId === 'ravine-stairs')).toBe(true);
    });

    it('explores ravine after returning from citadel', () => {
        const game = ravineGame();
        const levels = game.dnd.campaignLevels!;
        levels.activeLevelId = 'ravine_approach';
        game.dnd.explorationMap!.positions['0'] = 'ravine-stairs';
        game.dnd.explorationMap!.blueprintLevelId = 'ravine_approach';

        const update = inferBlueprintMapUpdate({
            game,
            narrative: 'The party walks north along the ravine edge toward the collapsed courtyard.',
            playerTurns: '[Barry] go north',
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(update?.levelTransition).toBeUndefined();
        expect(update?.move?.[0]?.locationId).toBe('collapsed-courtyard');
    });

    it('returns to town from the citadel', () => {
        const game = ravineGame();
        useCitadelRoom(game, 'kobold-lair');

        const update = inferBlueprintMapUpdate({
            game,
            narrative: 'The party makes the long trek back to Oakhurst.',
            playerTurns: '[Barry] We return to town.',
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(update?.levelTransition?.toLevelId).toBe('town_oakhurst');
        expect(update?.levelTransition?.toRoomId).toBe('market-square');
        expect(update?.move?.[0]?.locationId).toBe('market-square');
    });
});
