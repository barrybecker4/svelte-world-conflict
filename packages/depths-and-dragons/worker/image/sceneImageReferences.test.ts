import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../../src/lib/game/types';
import {
    assignSceneReferenceUrlsAfterScene,
    resolvePcPortraitUrl
} from './sceneImageReferences';
import { pcVisualEntityId } from '../../src/lib/game/character/characterPortraitAppearance';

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
                }
            },
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('resolvePcPortraitUrl', () => {
    it('builds portrait URL from PAGES_APP_URL and slug', () => {
        const game = gameWithGoblin();
        const sheet = game.dnd.sheets['0']!;
        const url = resolvePcPortraitUrl(
            { PAGES_APP_URL: 'http://127.0.0.1:5177/' } as import('../env').DndWorkerEnv,
            sheet
        );
        expect(url).toBe('http://127.0.0.1:5177/characters/dwarf-fighter-male/full.webp');
    });
});

describe('assignSceneReferenceUrlsAfterScene', () => {
    it('sets referenceImageUrl for matched NPCs without one', () => {
        const game = gameWithGoblin();
        const sceneUrl = 'https://session.example/scene.jpeg';
        const changed = assignSceneReferenceUrlsAfterScene(
            game,
            'Goblin scouts attack',
            [0],
            sceneUrl
        );
        expect(changed).toBe(true);
        expect(game.dnd.visualRegistry!['goblin-scout']?.referenceImageUrl).toBe(sceneUrl);
    });

    it('sets referenceImageUrl for present PCs without one', () => {
        const game = gameWithGoblin();
        const pcId = pcVisualEntityId(0);
        game.dnd.visualRegistry = {
            ...game.dnd.visualRegistry,
            [pcId]: {
                id: pcId,
                label: 'Barry',
                appearance: 'Dwarf fighter portrait look.'
            }
        };
        const sceneUrl = 'https://session.example/scene.jpeg';
        const changed = assignSceneReferenceUrlsAfterScene(game, 'Barry guards the door', [0], sceneUrl);
        expect(changed).toBe(true);
        expect(game.dnd.visualRegistry![pcId]?.referenceImageUrl).toBe(sceneUrl);
    });

    it('does not overwrite existing referenceImageUrl', () => {
        const game = gameWithGoblin();
        game.dnd.visualRegistry!['goblin-scout']!.referenceImageUrl = 'https://old.example/a.jpeg';
        const changed = assignSceneReferenceUrlsAfterScene(
            game,
            'Goblin scouts attack',
            [0],
            'https://new.example/b.jpeg'
        );
        expect(changed).toBe(false);
        expect(game.dnd.visualRegistry!['goblin-scout']?.referenceImageUrl).toBe(
            'https://old.example/a.jpeg'
        );
    });
});
