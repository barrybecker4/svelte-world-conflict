import { describe, expect, it } from 'vitest';
import { finalizeDmNarrative } from './finalizeDmNarrative';
import type { ChatMessage, CharacterSheet } from '@dnd/game-core/types';

const sheets: Record<string, CharacterSheet> = {
    '1': {
        id: 'foo',
        savingThrows: [],
        skills: [],
        spellSlots: {
            byLevel: {}
        },
        languages: [],
        notes: '',
        ownerSlot: 1,
        name: 'Druidica',
        race: 'Elf',
        class: 'Druid',
        gender: 'Female',
        level: 1,
        xp: 0,
        hp: { current: 10, max: 10 },
        ac: 12,
        abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
        conditions: [],
        inventory: [],
        spells: [],
        features: [],
        gold: 0,
        silver: 0
    }
};

describe('finalizeDmNarrative', () => {
    it('throws when post-processing removes all narration', () => {
        const userBatch: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 1,
                kind: 'action',
                text: 'pour oil on the machine',
                threadId: 'main'
            }
        ];
        const raw = `PLAYER TURN(S):\n[Druidica (Elf Druid, slot 1) / action] pour oil on the machine`;
        expect(() =>
            finalizeDmNarrative(raw, {
                userBatch,
                sheets,
                presentSlots: [1],
                recentPlayerSlots: [1]
            })
        ).toThrow(/no (usable )?narration/i);
    });

    it('keeps narration after a full RELEVANT RULES / PLAYER TURN(S) echo block', () => {
        const userBatch: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 1,
                kind: 'action',
                text: 'look for an entrance',
                threadId: 'main'
            }
        ];
        const narration =
            'Druidica finds a seam in the wall where cold air whistles through, hinting at a hidden entrance beyond.';
        const raw = `RELEVANT RULES:\n[SRD test]\nRule text.\n\nRECENT CHAT:\n[DM / system] The hall is quiet.\n\nPLAYER TURN(S):\n[Druidica (Elf Druid, slot 1) / action] look for an entrance\n\n${narration}`;
        expect(
            finalizeDmNarrative(raw, {
                userBatch,
                sheets,
                presentSlots: [1],
                recentPlayerSlots: [1]
            })
        ).toBe(narration);
    });

    it('keeps real narration while stripping echoed player lines', () => {
        const userBatch: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 1,
                kind: 'action',
                text: 'pour oil on the machine',
                threadId: 'main'
            }
        ];
        const raw = `Oil spreads across the gears.\n[Druidica (Elf Druid, slot 1) / action] pour oil on the machine`;
        expect(
            finalizeDmNarrative(raw, {
                userBatch,
                sheets,
                presentSlots: [1],
                recentPlayerSlots: [1]
            })
        ).toBe('Oil spreads across the gears.');
    });

    it('strips combat status blocks from narration', () => {
        const userBatch: ChatMessage[] = [];
        const raw = `Kobolds scuttle from the shadows.

Combat Status:
Barry: HP 10/10
Druidica: HP 10/10
Kobold 1: HP 5/5`;
        expect(
            finalizeDmNarrative(raw, {
                userBatch,
                sheets,
                presentSlots: [1],
                recentPlayerSlots: [1]
            })
        ).toBe('Kobolds scuttle from the shadows.');
    });

    it('strips internal combat markers and SERVER ROLL lines from narration', () => {
        const raw = `Fifi hesitates at the shore. <BEGIN COMBAT> Enemies: * 1x Giant Centipede
SERVER ROLL: 14
Fifi senses movement beneath the lilies.`;
        expect(
            finalizeDmNarrative(raw, {
                userBatch: [],
                sheets,
                presentSlots: [1],
                recentPlayerSlots: [1]
            })
        ).toBe(`Fifi hesitates at the shore.

Fifi senses movement beneath the lilies.`);
    });

    it('strips invented PC dialogue from narration', () => {
        const userBatch: ChatMessage[] = [];
        const barrySheet: CharacterSheet = {
            ...sheets['1']!,
            ownerSlot: 0,
            name: 'Barry'
        };
        const teresaSheet: CharacterSheet = {
            ...sheets['1']!,
            ownerSlot: 1,
            name: 'Teresa'
        };
        const multiSheets = { '0': barrySheet, '1': teresaSheet };
        const raw = 'Teresa turns to Barry and says, "We should leave." Barry nods before responding, "Agreed."';
        expect(
            finalizeDmNarrative(raw, {
                userBatch,
                sheets: multiSheets,
                presentSlots: [0, 1],
                recentPlayerSlots: [0, 1]
            })
        ).toBe('Teresa turns to Barry. Barry nods.');
    });

    it('strips follow-up quoted player speech after a PC sentence', () => {
        const userBatch: ChatMessage[] = [];
        const barrySheet: CharacterSheet = {
            ...sheets['1']!,
            ownerSlot: 0,
            name: 'Bar'
        };
        const fifiSheet: CharacterSheet = {
            ...sheets['1']!,
            ownerSlot: 1,
            name: 'Fifi'
        };
        const raw =
            'Bar clears his throat, breaking the silence. "Cleric, what have you got your eye on? Something does not feel right."';
        expect(
            finalizeDmNarrative(raw, {
                userBatch,
                sheets: { '0': barrySheet, '1': fifiSheet },
                presentSlots: [0, 1],
                recentPlayerSlots: [0, 1]
            })
        ).toBe('Bar clears his throat, breaking the silence.');
    });

    it('strips leaked scene image descriptor block before narration', () => {
        const userBatch: ChatMessage[] = [];
        const raw = `pc-0 (Baritha): Female human bard adventurer in iconic bard gear for a human; fixed face, skin tone, hair, body type, and full-body outfit as in the character sheet portrait; never change clothing or silhouette between scenes.
pc-1 (Ba): Female human cleric adventurer in iconic cleric gear for a human; fixed face, skin tone, hair, body type, and full-body outfit as in the character sheet portrait; never change clothing or silhouette between scenes.

Baritha lunges forward and drives her rapier into the creature's center mass as tendrils lash around the chamber.`;
        expect(
            finalizeDmNarrative(raw, {
                userBatch,
                sheets,
                presentSlots: [1],
                recentPlayerSlots: [1]
            })
        ).toBe(
            "Baritha lunges forward and drives her rapier into the creature's center mass as tendrils lash around the chamber."
        );
    });

    it('strips bare BEGIN, angle-bracket turns, and leaked [DM / system] prefix', () => {
        const userBatch: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 1,
                kind: 'action',
                text: 'check the perimeter of the campsite, making sure they have not been ambushed',
                threadId: 'main'
            }
        ];
        const fifiSheet: CharacterSheet = {
            ...sheets['1']!,
            name: 'Fifi',
            race: 'Half-Orc',
            class: 'Rogue'
        };
        const raw = `With that, the three of them settle in for the night, their minds racing with anticipation and excitement for the challenges ahead. <BEGIN> <Fifi (Half-Orc Rogue, slot 1) / action> check the perimeter of the campsite, making sure they haven't been ambushed.
[DM / system] Fifi gets up from her seat, her movements fluid and stealthy. She begins to circle the campsite.`;

        expect(
            finalizeDmNarrative(raw, {
                userBatch,
                sheets: { '1': fifiSheet },
                presentSlots: [1],
                recentPlayerSlots: [1]
            })
        ).toBe(
            `With that, the three of them settle in for the night, their minds racing with anticipation and excitement for the challenges ahead.

Fifi gets up from her seat, her movements fluid and stealthy.

She begins to circle the campsite.`
        );
    });

    it('strips leaked COMPASS NAV block from finalized narration', () => {
        const userBatch: ChatMessage[] = [
            { id: '1', t: 0, authorSlot: 0, kind: 'action', text: 'descend the staircase' }
        ];
        const raw = `As Bari begins to descend the staircase, the air grows colder.

The COMPASS NAV indicates:

 south: open → ravine-stairs (Ravine Stairs) [map button active]
 west: open → entrance-chamber (Entrance Chamber)

Please proceed.`;
        expect(
            finalizeDmNarrative(raw, {
                userBatch,
                sheets,
                presentSlots: [0],
                recentPlayerSlots: [0]
            })
        ).toBe('As Bari begins to descend the staircase, the air grows colder.');
    });

    it('keeps OOC whisper answers about map corridor directions', () => {
        const userBatch: ChatMessage[] = [
            {
                id: '1',
                t: 0,
                authorSlot: 0,
                kind: 'ooc',
                text: 'In which direction does the corridor lead? I thought it was west, but the map says that way is not open',
                threadId: 'main'
            }
        ];
        const raw =
            'West has no passage from this room on the map — that is correct. The open corridor leads east toward the Guardian Hall.';
        expect(
            finalizeDmNarrative(raw, {
                userBatch,
                sheets,
                presentSlots: [0],
                recentPlayerSlots: [0]
            })
        ).toBe(
            'West has no passage from this room on the map — that is correct.\n\nThe open corridor leads east toward the Guardian Hall.'
        );
    });

    it('strips trailing descriptors and exploration map leak after narration', () => {
        const userBatch: ChatMessage[] = [{ id: '1', t: 0, authorSlot: 1, kind: 'action', text: 'go north' }];
        const raw = `As Blob heads north along the ravine, the air grows colder.

pc-0 (Barry): Female human fighter adventurer in iconic fighter gear for a human; fixed face, skin tone, hair, body type, and full-body outfit as in the character sheet portrait; never change clothing or silhouette between scenes.

Current Exploration Map:
 Locations:
- ravine-stairs: "Ravine Stairs" at (0, 0)`;
        expect(
            finalizeDmNarrative(raw, {
                userBatch,
                sheets,
                presentSlots: [0, 1],
                recentPlayerSlots: [1]
            })
        ).toBe('As Blob heads north along the ravine, the air grows colder.');
    });
});
