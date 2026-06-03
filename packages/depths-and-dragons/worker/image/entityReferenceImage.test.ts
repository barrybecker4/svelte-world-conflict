import { describe, it, expect } from 'vitest';
import type { GameRecord } from '@dnd/game-core/types';
import { pcVisualEntityId } from '@dnd/game-core/character/visuals/characterPortraitAppearance';
import {
    buildEntityReferencePrompt,
    collectInvalidatedEntityReferenceIds,
    entityReferenceR2Key,
    listEntitiesNeedingReference
} from './entityReferenceImage';
import { entityReferenceSeed } from './sceneImageSeed';

function gameWithGoblin(): GameRecord {
    return {
        gameId: 'g',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
        dnd: {
            scenarioId: 's',
            sheets: {
                '0': {
                    id: 's0',
                    ownerSlot: 0,
                    name: 'Barry',
                    class: 'Fighter',
                    race: 'Dwarf',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    ac: 14,
                    abilities: { STR: 14, DEX: 10, CON: 12, INT: 10, WIS: 10, CHA: 10 },
                    savingThrows: [],
                    skills: [],
                    inventory: [],
                    spells: [],
                    spellSlots: { byLevel: {} },
                    languages: ['Common'],
                    features: [],
                    conditions: [],
                    xp: 0,
                    gold: 0,
                    notes: ''
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            visualRegistry: {
                'goblin-scout': {
                    id: 'goblin-scout',
                    label: 'Goblin scout',
                    appearance: 'Small green humanoid.'
                },
                [pcVisualEntityId(0)]: {
                    id: pcVisualEntityId(0),
                    label: 'Barry',
                    appearance: 'Dwarf fighter portrait look.'
                }
            },
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('buildEntityReferencePrompt', () => {
    it('describes a solo reference sheet for NPCs', () => {
        const prompt = buildEntityReferencePrompt(
            {
                id: 'goblin-scout',
                label: 'Goblin scout',
                appearance: 'Small green humanoid.'
            },
            false
        );
        expect(prompt).toContain('single subject only');
        expect(prompt).toContain('Goblin scout');
    });
});

describe('listEntitiesNeedingReference', () => {
    it('includes present PCs and matched NPCs without referenceImageUrl', () => {
        const game = gameWithGoblin();
        const needing = listEntitiesNeedingReference(game, 'Goblin scouts attack Barry', [0]);
        expect(needing.map((n) => n.entityId).sort()).toEqual(['goblin-scout', pcVisualEntityId(0)].sort());
    });

    it('skips entities that already have referenceImageUrl', () => {
        const game = gameWithGoblin();
        game.dnd.visualRegistry!['goblin-scout']!.referenceImageUrl =
            'https://session.example/scene-images/g/refs/goblin-scout.jpeg';
        const needing = listEntitiesNeedingReference(game, 'Goblin scouts attack Barry', [0]);
        expect(needing.map((n) => n.entityId)).toEqual([pcVisualEntityId(0)]);
    });
});

describe('entityReferenceSeed', () => {
    it('is deterministic per game and entity', () => {
        expect(entityReferenceSeed('game-a', 'goblin-scout')).toBe(
            entityReferenceSeed('game-a', 'goblin-scout')
        );
        expect(entityReferenceSeed('game-a', 'goblin-scout')).not.toBe(
            entityReferenceSeed('game-b', 'goblin-scout')
        );
    });
});

describe('entityReferenceR2Key', () => {
    it('stores refs under a stable game-scoped path', () => {
        expect(entityReferenceR2Key('game-1', 'goblin-scout')).toBe(
            'images/game-1/refs/goblin-scout.jpeg'
        );
    });
});

describe('collectInvalidatedEntityReferenceIds', () => {
    it('returns ids whose referenceImageUrl was cleared', () => {
        const before = {
            'goblin-scout': {
                id: 'goblin-scout',
                label: 'Goblin scout',
                appearance: 'Old look.',
                referenceImageUrl: 'https://example.com/ref.jpeg'
            }
        };
        const after = {
            'goblin-scout': {
                id: 'goblin-scout',
                label: 'Goblin scout',
                appearance: 'New look.'
            }
        };
        expect(collectInvalidatedEntityReferenceIds(before, after)).toEqual(['goblin-scout']);
    });
});
