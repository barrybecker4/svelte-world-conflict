import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../src/lib/game/types';
import { pcVisualEntityId } from '../src/lib/game/character/characterPortraitAppearance';
import { buildSceneImagePrompt, softenSceneImagePrompt } from './buildSceneImagePrompt';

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

    it('injects matching registry entities only', () => {
        const prompt = buildSceneImagePrompt(
            minimalGame(),
            'Goblin scouts ambush the party on the bridge',
            [0]
        );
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
        expect(prompt).toContain('Place the subject from input_image_0 in the scene');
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
