import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../../types';
import { formatCombatSceneAuthorityForPrompt } from './combatSceneAuthority';

function gameInBeastPens(): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 1,
        players: [{ slotIndex: 0, name: 'Barry', color: '#00f' }],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: { '0': { name: 'Barry' } as GameRecord['dnd']['sheets'][string] },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            campaignLevels: {
                mode: 'blueprint',
                activeLevelId: 'citadel_l2',
                levelsById: {
                    citadel_l2: {
                        blueprint: {
                            levelId: 'citadel_l2',
                            generatedAt: 1,
                            seed: 'test',
                            variantId: 'c',
                            mapVersion: 1,
                            rooms: [
                                {
                                    id: 'beast-pens',
                                    label: 'Beast Pens',
                                    appearance: 'dungeon',
                                    x: 0,
                                    y: 0,
                                    widthFt: 10,
                                    heightFt: 10
                                },
                                {
                                    id: 'fungus-grove',
                                    label: 'Fungus Grove',
                                    appearance: 'cavern',
                                    x: 1,
                                    y: 0,
                                    widthFt: 10,
                                    heightFt: 10
                                }
                            ],
                            connections: [],
                            entities: [
                                {
                                    id: 'beast-pens-monster-0',
                                    kind: 'monster',
                                    roomId: 'beast-pens',
                                    label: 'Wolf',
                                    count: 2,
                                    entityId: 'wolf'
                                },
                                {
                                    id: 'fungus-grove-monster-1',
                                    kind: 'monster',
                                    roomId: 'fungus-grove',
                                    label: 'Zombie',
                                    count: 2,
                                    entityId: 'zombie'
                                }
                            ]
                        },
                        revealState: {
                            entityStates: {
                                'beast-pens-monster-0': 'revealed',
                                'fungus-grove-monster-1': 'revealed'
                            }
                        }
                    }
                }
            },
            explorationMap: {
                blueprintLevelId: 'citadel_l2',
                locations: {
                    'beast-pens': { id: 'beast-pens', label: 'Beast Pens', x: 0, y: 0 },
                    'fungus-grove': { id: 'fungus-grove', label: 'Fungus Grove', x: 1, y: 0 }
                },
                connections: [],
                positions: { '0': 'beast-pens' },
                entityMarkers: {
                    'beast-pens': [
                        {
                            entityId: 'beast-pens-monster-0',
                            label: 'Wolf',
                            kind: 'monster',
                            state: 'active',
                            count: 2
                        }
                    ]
                }
            }
        },
        createdAt: Date.now()
    } as GameRecord;
}

describe('formatCombatSceneAuthorityForPrompt', () => {
    it('lists party room wolves and server enemy roll labels', () => {
        const block = formatCombatSceneAuthorityForPrompt(gameInBeastPens(), 0, [
            {
                id: 'srv-en-1-atk',
                label: 'Wolf bite',
                kind: 'attack',
                natural: 4,
                modifier: 4,
                total: 8,
                hit: false
            }
        ]);
        expect(block).toContain('Beast Pens');
        expect(block).toContain('beast-pens');
        expect(block).toContain('Wolf');
        expect(block).toContain('Wolf bite');
        expect(block).toContain('zombies');
        expect(block).not.toContain('Fungus Grove');
    });

    it('returns undefined when no hostiles and no combat rolls', () => {
        const game = gameInBeastPens();
        game.dnd.explorationMap!.entityMarkers = {};
        game.dnd.campaignLevels!.levelsById.citadel_l2!.revealState.entityStates = {};
        expect(formatCombatSceneAuthorityForPrompt(game, 0)).toBeUndefined();
    });

    it('lists defeated entities in the party room even when no active hostiles remain', () => {
        const game = gameInBeastPens();
        game.dnd.explorationMap!.entityMarkers = {};
        game.dnd.campaignLevels!.levelsById.citadel_l2!.revealState.entityStates = {
            'beast-pens-monster-0': 'defeated'
        };
        const block = formatCombatSceneAuthorityForPrompt(game, 0);
        expect(block).toContain('DEFEATED IN THIS ROOM');
        expect(block).toContain('beast-pens-monster-0');
        expect(block).toContain('Wolf');
        expect(block).toContain('Never contradict DEFEATED IN THIS ROOM');
    });
});
