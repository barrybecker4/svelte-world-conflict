import { describe, expect, it } from 'vitest';
import type { ChatMessage, GameRecord, Scenario } from '../../types';
import { ensureCampaignLevelsState, ensureLevelGenerated, projectActiveBlueprintMap } from '../../level/levelState';
import { applyPartyLayoutFromPlan, validateAndResolveMovement } from './applyPlayerBeatPlan';
import { createUnifiedPartyLayout } from '../../party/partyLayout';
import { layoutFromPartition } from '../../party/partyLayoutFromText';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';

const sunlessScenario = {
    id: 'sunless-citadel',
    useBlueprintLevels: true,
    startingLevelId: 'ravine_approach'
} as Scenario;

function ravineGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'beat-plan-move-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Bar', color: '#f00' }],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 'sheet-0',
                    ownerSlot: 0,
                    name: 'Bar',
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
            chatTail: [],
            party: createUnifiedPartyLayout([0])
        }
    };
    ensureCampaignLevelsState(game, sunlessScenario, [0], 'a');
    game.dnd.explorationMap!.positions['0'] = 'ravine-stairs';
    return game;
}

function descentStairsGame(): GameRecord {
    const game = ravineGame();
    ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
    ensureLevelGenerated(game, sunlessScenario, 'citadel_l2', [0], undefined, 'a');
    game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
    projectActiveBlueprintMap(game, [0], { '0': 'descent-stairs' });
    return game;
}

function actionMessage(text: string, authorSlot = 0, id = 'msg-1'): ChatMessage {
    return {
        id,
        t: Date.now(),
        authorSlot,
        kind: 'action',
        text,
        threadId: 'main'
    };
}

describe('validateAndResolveMovement', () => {
    it('accepts structured east step from ravine-stairs', () => {
        const game = ravineGame();
        const plan: PlayerBeatPlan = {
            movement: { steps: ['e'] },
            rolls: []
        };
        const { resolution, source } = validateAndResolveMovement(game, plan, [0]);
        expect(source).toBe('beatPlan');
        expect(resolution.status).toBe('accepted');
        if (resolution.status === 'accepted') {
            expect(resolution.toRoomId).toBe('twisted-grove');
        }
    });

    it('returns none when movement status is none', () => {
        const game = ravineGame();
        const { resolution } = validateAndResolveMovement(game, { movement: { status: 'none' }, rolls: [] }, [0]);
        expect(resolution.status).toBe('none');
    });

    it('uses client movementIntent when beat plan omits movement', () => {
        const game = ravineGame();
        const { resolution, source } = validateAndResolveMovement(
            game,
            { movement: { status: 'none' }, rolls: [] },
            [0],
            [
                {
                    ...actionMessage('Head west.'),
                    movementIntent: { steps: ['w'] }
                }
            ]
        );
        expect(source).toBe('clientMovementIntent');
        expect(resolution.status).toBe('accepted');
        if (resolution.status === 'accepted') {
            expect(resolution.toRoomId).toBe('old-road');
        }
    });

    it('blocks map UI movementIntent during active combat', () => {
        const game = ravineGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
        const levelState = game.dnd.campaignLevels!.levelsById.citadel_l1!;
        levelState.blueprint.entities.push({
            id: 'wolf-0',
            kind: 'monster',
            roomId: 'entry-chamber',
            label: 'Wolf',
            count: 1,
            entityId: 'wolf'
        });
        levelState.revealState.entityStates['wolf-0'] = 'active';

        const { resolution, source, mapMovementBlockedByCombat } = validateAndResolveMovement(
            game,
            { movement: { status: 'none' }, rolls: [] },
            [0],
            [
                {
                    ...actionMessage('Head east.'),
                    movementIntent: { steps: ['e'] }
                }
            ]
        );
        expect(mapMovementBlockedByCombat).toBe(true);
        expect(source).toBe('beatPlan');
        expect(resolution.status).toBe('none');
    });

    it('does not move from typed chat when beat plan omits movement', () => {
        const game = ravineGame();
        const { resolution, source, clientIntentIgnored } = validateAndResolveMovement(
            game,
            { movement: { status: 'none' }, rolls: [] },
            [0],
            [actionMessage('go west')]
        );
        expect(source).toBe('beatPlan');
        expect(clientIntentIgnored).toBeUndefined();
        expect(resolution.status).toBe('none');
    });

    it('rejects invalid south step from ravine-stairs', () => {
        const game = ravineGame();
        const { resolution } = validateAndResolveMovement(game, { movement: { steps: ['s'] }, rolls: [] }, [0]);
        expect(resolution.status).toBe('rejected');
    });

    it('prefers client levelTransition over beat plan same-level destinationRoomId at descent-stairs', () => {
        const game = descentStairsGame();
        const clientLt = {
            levelTransition: {
                kind: 'descend' as const,
                toLevelId: 'citadel_l2',
                toRoomId: 'chasm-landing'
            }
        };
        const { resolution, source } = validateAndResolveMovement(
            game,
            { movement: { destinationRoomId: 'entry-chamber' }, rolls: [] },
            [0],
            [{ ...actionMessage('descend the staircase'), movementIntent: clientLt }]
        );
        expect(source).toBe('clientMovementIntent');
        expect(resolution.status).toBe('accepted');
        if (resolution.status === 'accepted') {
            expect(resolution.toRoomId).toBe('chasm-landing');
            expect(resolution.mapUpdate.levelTransition?.toLevelId).toBe('citadel_l2');
        }
    });

    it('recovers levelTransition from descend action text when movementIntent is missing', () => {
        const game = descentStairsGame();
        const { resolution, source } = validateAndResolveMovement(
            game,
            { movement: { destinationRoomId: 'entry-chamber' }, rolls: [] },
            [0],
            [actionMessage('descend the staircase')]
        );
        expect(source).toBe('clientMovementIntent');
        expect(resolution.status).toBe('accepted');
        if (resolution.status === 'accepted') {
            expect(resolution.toRoomId).toBe('chasm-landing');
        }
    });

    it('ignores invalid partial levelTransition and recovers from action text', () => {
        const game = descentStairsGame();
        const { resolution, source } = validateAndResolveMovement(
            game,
            { movement: { status: 'none' }, rolls: [] },
            [0],
            [
                {
                    ...actionMessage('descend the staircase'),
                    movementIntent: { levelTransition: { kind: 'descend' } }
                }
            ]
        );
        expect(source).toBe('clientMovementIntent');
        expect(resolution.status).toBe('accepted');
        if (resolution.status === 'accepted') {
            expect(resolution.toRoomId).toBe('chasm-landing');
        }
    });

    it('splits party when beat plan lists two groups', () => {
        const game = ravineGame();
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const batch = [actionMessage('Bar goes east while Withers goes west')];
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'Bar goes east' },
                            { sheetIds: ['1'], actionText: 'Withers goes west' }
                        ]
                    }
                }
            },
            batch
        );
        expect(result.changed).toBe(true);
        expect(result.split?.groups).toHaveLength(2);
        expect(game.dnd.party!.groups).toHaveLength(2);
        expect(result.followUpTurns).toHaveLength(2);
    });

    it('ignores beat plan split when groups share the same cooperative action', () => {
        const game = ravineGame();
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const batch = [actionMessage('fight the skeletons')];
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'fight the skeletons' },
                            { sheetIds: ['1'], actionText: 'fight the skeletons' }
                        ]
                    }
                }
            },
            batch
        );
        expect(result.changed).toBe(false);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('ignores beat plan split when one PC attacks and beat plan assigns per-PC combat', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.name = 'Druidica';
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Bar'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const batch = [actionMessage('stab the wolves')];
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'Druidica stabs the wolves' },
                            { sheetIds: ['1'], actionText: 'Bar attacks the wolves' }
                        ]
                    }
                }
            },
            batch
        );
        expect(result.changed).toBe(false);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('ignores beat plan split when two players attack the same encounter', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.name = 'Bari';
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Fifi'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const batch = [
            actionMessage('shoot the goblins with arrows', 0, 'msg-bari'),
            actionMessage('breath fire on them', 1, 'msg-fifi')
        ];
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'shoot the goblins with arrows' },
                            { sheetIds: ['1'], actionText: 'breath fire on them' }
                        ]
                    }
                }
            },
            batch
        );
        expect(result.changed).toBe(false);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('still splits when two players go to different locations', () => {
        const game = ravineGame();
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const batch = [
            actionMessage('Bar goes east', 0, 'msg-bar'),
            actionMessage('Withers goes west', 1, 'msg-withers')
        ];
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'Bar goes east' },
                            { sheetIds: ['1'], actionText: 'Withers goes west' }
                        ]
                    }
                }
            },
            batch
        );
        expect(result.changed).toBe(true);
        expect(game.dnd.party!.groups).toHaveLength(2);
    });

    it('ignores beat plan split when groups paraphrase the same combat action', () => {
        const game = ravineGame();
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const batch = [actionMessage('Fight the orcs until they are defeated.')];
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [
                            {
                                sheetIds: ['0'],
                                actionText: 'Fight the orcs until they are defeated'
                            },
                            { sheetIds: ['1'], actionText: 'Fight the orcs' }
                        ]
                    }
                }
            },
            batch
        );
        expect(result.changed).toBe(false);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('does not append synthetic split routing messages to chatTail', () => {
        const game = ravineGame();
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const batch = [actionMessage('Bar goes east while Withers goes west')];
        const before = game.dnd.chatTail.length;
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'Bar goes east' },
                            { sheetIds: ['1'], actionText: 'Withers goes west' }
                        ]
                    }
                }
            },
            batch
        );
        expect(result.changed).toBe(true);
        expect(result.followUpTurns).toHaveLength(2);
        expect(result.followUpTurns.every(t => t.messages.every(m => m.internal))).toBe(true);
        expect(game.dnd.chatTail.length).toBe(before + 2);
        expect(game.dnd.chatTail.some(m => m.kind === 'action' && !m.internal)).toBe(false);
    });

    it('ignores beat plan split when a group lacks actionText', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.name = 'Bari';
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const batch = [
            {
                ...actionMessage('together we kill the leader and any remaining kobolds'),
                authorSlot: 0
            }
        ];
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [{ sheetIds: ['0'], actionText: 'kill the leader' }, { sheetIds: ['1'] }]
                    }
                }
            },
            batch
        );
        expect(result.changed).toBe(false);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('does not split when one PC buys for the party while allies wait', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.name = 'Bari';
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const batch = [
            actionMessage('Buy bread for each of us, then ask "Have you had any trouble around these parts?"')
        ];
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [
                            {
                                sheetIds: ['0'],
                                actionText: 'Buy bread for each of us, then ask about local trouble'
                            },
                            { sheetIds: ['1'], actionText: 'wait at the stall' }
                        ]
                    }
                }
            },
            batch
        );
        expect(result.changed).toBe(false);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('does not split when one actor divides party into non-geographic tasks', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.name = 'Bari';
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const batch = [
            actionMessage('Buy bread for each of us, then ask "Have you had any trouble around these parts?"')
        ];
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'Buy bread for each of us' },
                            { sheetIds: ['1'], actionText: 'Ask about local trouble' }
                        ]
                    }
                }
            },
            batch
        );
        expect(result.changed).toBe(false);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('still splits when one message sends PCs to different locations', () => {
        const game = ravineGame();
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const batch = [actionMessage('Bar goes east while Withers goes west')];
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'Bar goes east' },
                            { sheetIds: ['1'], actionText: 'Withers goes west' }
                        ]
                    }
                }
            },
            batch
        );
        expect(result.changed).toBe(true);
        expect(game.dnd.party!.groups).toHaveLength(2);
    });

    it('does not regroup from chat text without beat plan regroup flag', () => {
        const game = ravineGame();
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Fifi'
        };
        game.dnd.party = layoutFromPartition([0, 1], [[0], [1]]);
        const batch = [
            {
                ...actionMessage('Help fight the skeletons'),
                authorSlot: 1,
                threadId: game.dnd.party!.groups[1]!.threadId
            }
        ];
        const result = applyPartyLayoutFromPlan(game, { movement: { status: 'none' }, rolls: [] }, batch);
        expect(result.regrouped).toBe(false);
        expect(game.dnd.party!.groups).toHaveLength(2);
    });

    it('does not split when one PC picks a lock', () => {
        const game = ravineGame();
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Bar'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const batch = [actionMessage('Pick the lock on the east door and open it')];
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [{ id: 'lock', label: 'Pick lock', kind: 'check', sheetId: '0', dc: 10 }],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'Fifi picks the lock' },
                            { sheetIds: ['1'], actionText: 'Bar waits in the chamber' }
                        ]
                    }
                }
            },
            batch
        );
        expect(result.changed).toBe(false);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('splits when one PC goes through a door while allies remain', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.name = 'Fifi';
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Bar'
        };
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const batch = [actionMessage('go through the door', 0)];
        const result = applyPartyLayoutFromPlan(
            game,
            {
                movement: { destinationRoomId: 'guardian-hall', slots: ['0'] },
                rolls: [],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'Fifi goes through the door into guardian-hall' },
                            { sheetIds: ['1'], actionText: 'Bar remains in current room' }
                        ]
                    }
                }
            },
            batch
        );
        expect(result.changed).toBe(true);
        expect(game.dnd.party!.groups).toHaveLength(2);
    });

    it('does not regroup from player text without beat plan regroup flag', () => {
        const game = ravineGame();
        game.dnd.sheets['0']!.name = 'Fifi';
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Bar'
        };
        game.dnd.party = layoutFromPartition([0, 1], [[0], [1]]);
        const batch = [actionMessage('Go east and rejoin Bar')];
        const result = applyPartyLayoutFromPlan(game, { movement: { status: 'none' }, rolls: [] }, batch);
        expect(result.regrouped).toBe(false);
        expect(game.dnd.party!.groups).toHaveLength(2);
    });

    it('regroups when beat plan sets regroup on a split party', () => {
        const game = ravineGame();
        game.dnd.sheets['1'] = {
            ...game.dnd.sheets['0']!,
            id: 'sheet-1',
            ownerSlot: 1,
            name: 'Withers'
        };
        game.dnd.party = layoutFromPartition([0, 1], [[0], [1]]);
        const regroup = applyPartyLayoutFromPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                partyLayout: { regroup: true }
            },
            [actionMessage('regroup')]
        );
        expect(regroup.regrouped).toBe(true);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('uses client destinationRoomId when two neighbors share a compass tag', () => {
        const game = ravineGame();
        game.dnd.explorationMap!.positions['0'] = 'old-road';
        const { resolution, source } = validateAndResolveMovement(
            game,
            { movement: { status: 'none' }, rolls: [] },
            [0],
            [
                {
                    ...actionMessage('Head to Twisted Grove.'),
                    movementIntent: { destinationRoomId: 'twisted-grove' }
                }
            ]
        );
        expect(source).toBe('clientMovementIntent');
        expect(resolution.status).toBe('accepted');
        if (resolution.status === 'accepted') {
            expect(resolution.toRoomId).toBe('twisted-grove');
        }
    });
});
