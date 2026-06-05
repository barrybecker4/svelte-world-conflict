import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../../types';
import { parseBookkeepingDiff } from '../schema';
import { applyBookkeepingDiff } from './applyBookkeepingDiff';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap
} from '../../level/levelState';
import type { MapDirection } from '../../map/directions/mapDirections';
import { validateAndResolveMovement } from '../../turn/apply/applyPlayerBeatPlan';
import { createUnifiedPartyLayout } from '../../party/partyLayout';
import { applyPartyLayoutFromPlan } from '../../turn/apply/applyPlayerBeatPlan';
import { createExplorationMap } from '../../map/explorationMap';

function validatedMovementForSteps(game: GameRecord, steps: MapDirection[]) {
    return validateAndResolveMovement(game, { movement: { steps }, rolls: [] }, [0]).resolution;
}

function minimalGame(): GameRecord {
    return {
        gameId: 'g',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 's0',
                    ownerSlot: 0,
                    name: 'Barry',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    ac: 14,
                    abilities: { STR: 14, DEX: 10, CON: 12, INT: 10, WIS: 10, CHA: 10 },
                    savingThrows: [],
                    skills: [],
                    inventory: [],
                    spells: [],
                    spellSlots: {
                        byLevel: {
                            '1': { max: 2, used: 0 }
                        }
                    },
                    languages: ['Common'],
                    features: [],
                    conditions: ['prone'],
                    xp: 0,
                    gold: 0,
                    notes: ''
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            party: createUnifiedPartyLayout([0]),
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('applyBookkeepingDiff threadId', () => {
    it('stamps events with the active thread', () => {
        const game = minimalGame();
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [{ kind: 'combat', text: 'Goblin slain', actors: ['Barry'] }]
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'thread-east');
        expect(game.dnd.log.recentEvents[0]!.threadId).toBe('thread-east');
    });
});

describe('applyBookkeepingDiff sheet deltas', () => {
    it('applies condition add and remove', () => {
        const game = minimalGame();
        const diff = parseBookkeepingDiff({
            deltas: [
                {
                    sheetId: '0',
                    conditionAdd: ['grappled'],
                    conditionRemove: ['prone']
                }
            ],
            events: []
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main');
        expect(game.dnd.sheets['0']!.conditions).toContain('grappled');
        expect(game.dnd.sheets['0']!.conditions).not.toContain('prone');
    });

    it('applies spell slot use and long rest recovery', () => {
        const game = minimalGame();
        const useDiff = parseBookkeepingDiff({
            deltas: [{ sheetId: '0', spellSlotUse: { level: 1, count: 1 } }],
            events: []
        });
        applyBookkeepingDiff(game, useDiff!, Date.now(), 'main');
        expect(game.dnd.sheets['0']!.spellSlots.byLevel['1']!.used).toBe(1);

        const restDiff = parseBookkeepingDiff({
            deltas: [{ sheetId: '0', longRest: true }],
            events: []
        });
        applyBookkeepingDiff(game, restDiff!, Date.now(), 'main');
        expect(game.dnd.sheets['0']!.spellSlots.byLevel['1']!.used).toBe(0);
    });

    it('merges split party when partyRegroup is true', () => {
        const game = minimalGame();
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 's1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'Barry goes east' },
                            { sheetIds: ['1'], actionText: 'Withers goes west' }
                        ]
                    }
                }
            },
            [
                {
                    id: 'a',
                    t: 1,
                    authorSlot: 0,
                    kind: 'action',
                    text: 'Barry goes east while Withers goes west',
                    threadId: 'main'
                }
            ]
        );
        expect(game.dnd.party!.groups).toHaveLength(2);

        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            partyRegroup: true
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main', {
            narrative: 'Barry and Withers meet back at the fork and wait together.',
            playerTurns: 'We regroup at the fork.',
            beatPlan: {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: { regroup: true }
            }
        });
        expect(game.dnd.party!.groups).toHaveLength(1);
        expect(game.dnd.chatTail.some((m) => m.text === 'The party regroups.')).toBe(true);
    });
});

describe('applyBookkeepingDiff OOC map suppression', () => {
    it('does not apply map updates on OOC-only beats', () => {
        const game = minimalGame();
        game.dnd.explorationMap = createExplorationMap([0], {
            id: 'start',
            label: 'Start',
            x: 0,
            y: 0
        })!;
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            mapUpdate: {
                discover: [
                    {
                        id: 'north-passage',
                        label: 'North Passage',
                        connectFrom: 'start',
                        connectDirection: 'n'
                    }
                ]
            }
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main', {
            narrative: 'A baroque corridor stretches north into darkness.',
            playerTurns: '[Bar / ooc] Add objectives like "avoid deadly traps".',
            oocOnlyBeat: true
        });
        expect(game.dnd.explorationMap?.locations['north-passage']).toBeUndefined();
    });

    it('applies custom objectives from OOC bookkeeping diff', () => {
        const game = minimalGame();
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            objectiveUpdate: {
                customObjectivesAdd: [
                    {
                        id: 'avoid-traps',
                        title: 'Avoid deadly traps',
                        description: 'Navigate treacherous tunnels and avoid deadly traps'
                    }
                ]
            }
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main', { oocOnlyBeat: true });
        expect(game.dnd.objectiveProgress?.customObjectives).toHaveLength(1);
        expect(game.dnd.objectiveProgress?.revealedObjectiveIds).toContain('avoid-traps');
    });

    it('applies doorStates from OOC bookkeeping diff', () => {
        const game = minimalGame();
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        ensureLevelGenerated(game, scenario, 'citadel_l1', [0], undefined, 'a');
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                mapUpdate: {
                    doorStates: [{ from: 'entry-chamber', to: 'trapped-corridor', open: true }]
                }
            })!,
            Date.now(),
            'main',
            {
                narrative:
                    'The west door is partially open, making it a viable entry point.',
                playerTurns: '[Fifi / ooc] since the west door is ajar, it should show as unblocked',
                oocOnlyBeat: true
            }
        );
        const westConn = game.dnd.explorationMap!.connections.find(
            (c) =>
                (c.from === 'entry-chamber' && c.to === 'trapped-corridor') ||
                (c.from === 'trapped-corridor' && c.to === 'entry-chamber')
        );
        expect(westConn?.doorOpen).toBe(true);
    });
});

describe('applyBookkeepingDiff blueprint mode', () => {
    it('updates map when traveling north from ravine-stairs', () => {
        const game = minimalGame();
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({ deltas: [], events: [] })!,
            Date.now(),
            'main',
            {
                narrative: 'The party walks north along the ravine.',
                playerTurns: '[Barry] Head north.',
                validatedMovement: validatedMovementForSteps(game, ['n'])
            }
        );
        expect(game.dnd.explorationMap?.positions['0']).toBe('collapsed-courtyard');
        expect(game.dnd.explorationMap?.exploredBySlot['0']).toContain('collapsed-courtyard');
    });

    it('updates map when traveling east from ravine-stairs to twisted-grove', () => {
        const game = minimalGame();
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({ deltas: [], events: [] })!,
            Date.now(),
            'main',
            {
                narrative: 'Bar walks east toward the twisted grove along the ravine rim.',
                playerTurns: '[Barry] go east',
                validatedMovement: validatedMovementForSteps(game, ['e'])
            }
        );
        expect(game.dnd.explorationMap?.positions['0']).toBe('twisted-grove');
        expect(game.dnd.explorationMap?.exploredBySlot['0']).toContain('twisted-grove');
    });

    it('updates map when traveling west from ravine-stairs to old-road', () => {
        const game = minimalGame();
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({ deltas: [], events: [] })!,
            Date.now(),
            'main',
            {
                narrative: 'Bar follows the old cart track west along the ravine edge.',
                playerTurns: '[Barry] go west',
                validatedMovement: validatedMovementForSteps(game, ['w'])
            }
        );
        expect(game.dnd.explorationMap?.positions['0']).toBe('old-road');
        expect(game.dnd.explorationMap?.exploredBySlot['0']).toContain('old-road');
    });

    it('does not apply movement from bookkeeping alone in blueprint mode', () => {
        const game = minimalGame();
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            mapUpdate: {
                reveal: [{ roomId: 'twisted-grove' }],
                move: [{ slot: '0', locationId: 'twisted-grove' }]
            }
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main');
        expect(game.dnd.explorationMap?.exploredBySlot['0']).not.toContain('twisted-grove');
        expect(game.dnd.explorationMap?.positions['0']).toBe('ravine-stairs');
    });

    it('opens south tunnel from bookkeeping doorStates in blueprint mode', () => {
        const game = minimalGame();
        game.dnd.scenarioId = 'crypt-of-the-ember-king';
        game.dnd.campaignLevels = undefined;
        const scenario = {
            id: 'crypt-of-the-ember-king',
            useBlueprintLevels: true,
            startingLevelId: 'crypt_l1'
        } as import('../../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        game.dnd.campaignLevels!.activeLevelId = 'crypt_l1';
        ensureLevelGenerated(game, scenario, 'crypt_l1', [0], undefined, 'a');
        projectActiveBlueprintMap(game, [0], { '0': 'sealed-doors' });
        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                mapUpdate: {
                    doorStates: [{ from: 'sealed-doors', to: 'guardian-hall', open: true }]
                }
            })!,
            Date.now(),
            'main',
            {
                narrative: 'A narrow tunnel leads south from the sealed doors.',
                playerTurns: '[Bar] OOC: Is there a tunnel south?'
            }
        );
        const southConn = game.dnd.explorationMap!.connections.find(
            (c) =>
                (c.from === 'sealed-doors' && c.to === 'guardian-hall') ||
                (c.from === 'guardian-hall' && c.to === 'sealed-doors')
        );
        expect(southConn?.doorOpen).toBe(true);
    });

    it('opens west door from bookkeeping doorStates', () => {
        const game = minimalGame();
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        ensureLevelGenerated(game, scenario, 'citadel_l1', [0], undefined, 'a');
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
        applyBookkeepingDiff(
            game,
            parseBookkeepingDiff({
                deltas: [],
                events: [],
                mapUpdate: {
                    doorStates: [{ from: 'entry-chamber', to: 'trapped-corridor', open: true }]
                }
            })!,
            Date.now(),
            'main',
            {
                narrative:
                    'Bari smashes through the door on the west; it gives way and she slips through the opening.'
            }
        );
        const westConn = game.dnd.explorationMap!.connections.find(
            (c) =>
                (c.from === 'entry-chamber' && c.to === 'trapped-corridor') ||
                (c.from === 'trapped-corridor' && c.to === 'entry-chamber')
        );
        expect(westConn?.doorOpen).toBe(true);
    });

    it('rejects unknown discover ids in blueprint mode', () => {
        const game = minimalGame();
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            mapUpdate: {
                discover: [
                    {
                        id: 'fake-room',
                        label: 'Fake Room',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 'n'
                    }
                ]
            }
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main');
        expect(game.dnd.explorationMap?.locations['fake-room']).toBeUndefined();
    });
});
