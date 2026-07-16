import { describe, it, expect } from 'vitest';
import type { ExplorationMap, GameRecord } from '@dnd/game-core/types';
import { pcVisualEntityId } from '@dnd/game-core/character/visuals/characterPortraitAppearance';
import { buildSceneImagePrompt, FLUX_PROMPT_MAX, softenSceneImagePrompt } from './buildSceneImagePrompt';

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
                    appearance: 'Small green humanoid in rusted leather armor.'
                },
                dragon: {
                    id: 'dragon',
                    label: 'Ancient red dragon',
                    appearance: 'Massive crimson wyrm.'
                }
            },
            chatTail: []
        },
        createdAt: Date.now()
    };
}

function gameWithMap(map: ExplorationMap, base = minimalGame()): GameRecord {
    return {
        ...base,
        dnd: { ...base.dnd, explorationMap: map }
    };
}

describe('buildSceneImagePrompt', () => {
    it('includes style prefix and scene', () => {
        const prompt = buildSceneImagePrompt(minimalGame(), 'Torchlit cave entrance', [0]);
        expect(prompt).toContain('Realistic cinematic fantasy illustration');
        expect(prompt).toContain('blood');
        expect(prompt).toContain('locked appearance');
        expect(prompt).toContain('Torchlit cave entrance');
    });

    it('includes present PC race and class', () => {
        const prompt = buildSceneImagePrompt(minimalGame(), 'Combat on the bridge', [0]);
        expect(prompt).toContain('Barry:');
        expect(prompt).toContain('Dwarf');
        expect(prompt).toContain('Fighter');
    });

    it('constrains solo scenes to exactly one player character', () => {
        const prompt = buildSceneImagePrompt(minimalGame(), 'Torchlit tunnel entrance', [0]);
        expect(prompt).toContain('Exactly one player character in the scene (Barry)');
        expect(prompt).toContain('no other party members');
    });

    it('injects matching registry entities only', () => {
        const prompt = buildSceneImagePrompt(minimalGame(), 'Goblin scouts ambush the party on the bridge', [0]);
        expect(prompt).toContain('Small green humanoid in rusted leather armor');
        expect(prompt).not.toContain('Massive crimson wyrm');
    });

    it('uses reference index lines and includes species/race info from description', () => {
        const game = minimalGame();
        const pcId = pcVisualEntityId(0);
        const refs = [
            {
                entityId: pcId,
                label: 'Barry',
                description: 'Male Dwarf Fighter',
                blob: new Blob(),
                source: 'portrait' as const
            }
        ];
        const prompt = buildSceneImagePrompt(game, 'Combat on the bridge', [0], refs);
        expect(prompt).toContain('Image 0');
        expect(prompt).toContain('Barry');
        expect(prompt).toContain('Male Dwarf Fighter');
        expect(prompt).toContain('input_image_0');
        expect(prompt).toContain('Place only the subject from input_image_0 in the scene');
        expect(prompt).toContain('no additional human adventurers');
        expect(prompt).toContain('Exactly one player character in the scene (Barry)');
        expect(prompt).toContain('Scene composition only');
        expect(prompt).toContain('Combat on the bridge');
        // The dragonborn note is part of the standing reference-binding guidance.
        expect(prompt).toContain('dragonborn');
    });

    it('falls back to the label when a reference has no description', () => {
        const game = minimalGame();
        const refs = [
            {
                entityId: 'pc-0',
                label: 'Barry',
                description: '',
                blob: new Blob(),
                source: 'portrait' as const
            }
        ];
        const prompt = buildSceneImagePrompt(game, 'Combat', [0], refs);
        expect(prompt).toContain('shows Barry;');
    });

    it('uses map presences for creatures in a named orc camp with wolves', () => {
        const game = gameWithMap({
            locations: {
                'orc-war-camp': { id: 'orc-war-camp', label: 'Orc War Camp', x: 0, y: 0 }
            },
            connections: [],
            positions: { '0': 'orc-war-camp' },
            exploredBySlot: { '0': ['orc-war-camp'] },
            regionAppearance: { 'orc-war-camp': 'cavern' },
            locationLevels: { 'orc-war-camp': -1 },
            presences: {
                'orc-war-camp': [{ entityId: 'wolf', label: 'Wolf', count: 2 }]
            }
        });
        game.dnd.visualRegistry = {
            wolf: {
                id: 'wolf',
                label: 'Wolf',
                appearance: 'Grey wolves with yellow eyes.'
            },
            'orc-brute': {
                id: 'orc-brute',
                label: 'Orc brute',
                appearance: 'Large green orc.'
            }
        };
        const prompt = buildSceneImagePrompt(game, 'Bar enters Orc War Camp with clashing steel', [0]);
        expect(prompt).toContain('Wolf ×2');
        expect(prompt).toContain('authoritative');
        expect(prompt).toContain('Enemy headcount');
        expect(prompt).toContain('exactly 2 living Wolf');
        expect(prompt).not.toContain('Orc brute');
    });

    it('injects underground environment constraints from the map', () => {
        const game = gameWithMap({
            locations: {
                'kobold-lair': { id: 'kobold-lair', label: 'Kobold Lair', x: 0, y: 0 }
            },
            connections: [],
            positions: { '0': 'kobold-lair' },
            exploredBySlot: { '0': ['kobold-lair'] },
            regionAppearance: { 'kobold-lair': 'dungeon' },
            locationLevels: { 'kobold-lair': -2 }
        });
        const prompt = buildSceneImagePrompt(game, 'Torchlit skirmish in the chamber', [0]);
        expect(prompt).toContain('Scene setting (authoritative)');
        expect(prompt).toContain('No visible sky');
        expect(prompt).toContain('indoor mapped room');
        expect(prompt).toContain('Torchlit skirmish in the chamber');
    });

    it('drops outdoor surface composition when the mapped room is indoor', () => {
        const game = gameWithMap({
            locations: {
                'ash-antechamber': { id: 'ash-antechamber', label: 'Ash Antechamber', x: 0, y: 0 }
            },
            connections: [],
            positions: { '0': 'ash-antechamber' },
            exploredBySlot: { '0': ['ash-antechamber'] },
            regionAppearance: { 'ash-antechamber': 'dungeon' },
            locationLevels: { 'ash-antechamber': -1 }
        });
        const prompt = buildSceneImagePrompt(
            game,
            'Heat shimmers above a sunken stair; ash drifts on a wind under open sky.',
            [0]
        );
        expect(prompt).toContain('Ash Antechamber');
        expect(prompt).toContain('indoor mapped room');
        expect(prompt).not.toContain('sunken stair');
        expect(prompt).not.toContain('Heat shimmers');
        expect(prompt).not.toContain('ash drifts');
    });

    it('injects outdoor environment and omits underground sky ban', () => {
        const game = gameWithMap({
            locations: {
                grove: { id: 'grove', label: 'Twisted Grove', x: 0, y: 0 }
            },
            connections: [],
            positions: { '0': 'grove' },
            exploredBySlot: { '0': ['grove'] },
            regionAppearance: { grove: 'outdoor' },
            locationLevels: { grove: 0 }
        });
        const prompt = buildSceneImagePrompt(game, 'Wind in the trees', [0]);
        expect(prompt).toContain('Open sky');
        expect(prompt).not.toContain('No visible sky');
    });

    it('includes prior room note on revisit', () => {
        const game = gameWithMap({
            locations: { hall: { id: 'hall', label: 'Entry Hall', x: 0, y: 0 } },
            connections: [],
            positions: { '0': 'hall' },
            exploredBySlot: { '0': ['hall'] },
            regionAppearance: { hall: 'dungeon' },
            locationLevels: { hall: -1 }
        });
        game.dnd.locationSceneNotes = {
            hall: 'Scene setting (authoritative): "Entry Hall" — dungeon. Torchlit stone.'
        };
        const prompt = buildSceneImagePrompt(game, 'Another fight', [0]);
        expect(prompt).toContain('Return to this place');
        expect(prompt).toContain('match prior established look');
    });

    it('reference path includes environment block', () => {
        const game = gameWithMap({
            locations: { hall: { id: 'hall', label: 'Entry Hall', x: 0, y: 0 } },
            connections: [],
            positions: { '0': 'hall' },
            exploredBySlot: { '0': ['hall'] },
            regionAppearance: { hall: 'dungeon' },
            locationLevels: { hall: -1 }
        });
        const refs = [
            {
                entityId: 'pc-0',
                label: 'Barry',
                description: 'Male Dwarf Fighter',
                blob: new Blob(),
                source: 'portrait' as const
            }
        ];
        const prompt = buildSceneImagePrompt(game, 'Standoff', [0], refs);
        expect(prompt).toContain('Scene setting (authoritative)');
        expect(prompt).toContain('No visible sky');
        expect(prompt).toContain('Scene composition only');
    });

    it('stays within FLUX_PROMPT_MAX when content is long', () => {
        const game = minimalGame();
        const longScene = 'z'.repeat(3000);
        const prompt = buildSceneImagePrompt(game, longScene, [0]);
        expect(prompt.length).toBeLessThanOrEqual(FLUX_PROMPT_MAX);
        expect(prompt).toContain('Realistic cinematic fantasy illustration');
    });

    it('always includes present PC locked appearance even when DM prompt omits PC name', () => {
        const game = minimalGame();
        const pcId = pcVisualEntityId(0);
        game.dnd.visualRegistry = {
            ...game.dnd.visualRegistry,
            [pcId]: {
                id: pcId,
                label: 'Barry',
                appearance: 'Stocky dwarf fighter in plate; red beard; fixed portrait look.',
                lastSeenAt: 1
            }
        };
        const prompt = buildSceneImagePrompt(game, 'Torchlit empty corridor', [0]);
        expect(prompt).toContain('Stocky dwarf fighter in plate');
        expect(prompt).not.toContain('muted earth tones');
    });
});

describe('softenSceneImagePrompt', () => {
    it('replaces moderation-sensitive terms', () => {
        const softened = softenSceneImagePrompt('A bloody visceral combat with gore');
        expect(softened).not.toMatch(/\bblood\b/i);
        expect(softened).toContain('injury');
    });
});
