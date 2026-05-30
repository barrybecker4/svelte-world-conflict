import { describe, it, expect } from 'vitest';
import { stripLeakedScenePromptForDisplay } from './stripLeakedScenePrompt';

describe('stripLeakedScenePromptForDisplay', () => {
    it('removes top-of-message leaked descriptor block', () => {
        const text = `pc-0 (Baritha): Female human bard adventurer in iconic bard gear for a human; fixed face, skin tone, hair, body type, and full-body outfit as in the character sheet portrait; never change clothing or silhouette between scenes.
pc-1 (Ba): Female human cleric adventurer in iconic cleric gear for a human; fixed face, skin tone, hair, body type, and full-body outfit as in the character sheet portrait; never change clothing or silhouette between scenes.

Baritha presses the attack while Ba calls on divine light.`;
        expect(stripLeakedScenePromptForDisplay(text)).toBe(
            'Baritha presses the attack while Ba calls on divine light.'
        );
    });

    it('removes trailing descriptor lines and exploration map leak', () => {
        const text = `As Blob heads north along the ravine, the twisted tree branches continue to loom overhead.

Suddenly, a faint rustling noise echoes through the undergrowth ahead.

pc-0 (Barry): Female human fighter adventurer in iconic fighter gear for a human; fixed face, skin tone, hair, body type, and full-body outfit as in the character sheet portrait; never change clothing or silhouette between scenes.
pc-1 (Blob): Female tiefling sorcerer adventurer in iconic sorcerer gear for a tiefling; fixed face, skin tone, hair, body type, and full-body outfit as in the character sheet portrait; never change clothing or silhouette between scenes.
tree (Twisted Tree): The twisted tree branches creak ominously above her.

Current Exploration Map:

 Locations:
- ravine-stairs: "Ravine Stairs" at (0.16, 0.16) [outdoor]
 Connections:
- ravine-stairs <-> ravine-widening
 Positions:
- slot 0 at ravine-stairs-e-passage`;
        expect(stripLeakedScenePromptForDisplay(text)).toBe(
            `As Blob heads north along the ravine, the twisted tree branches continue to loom overhead.

Suddenly, a faint rustling noise echoes through the undergrowth ahead.`
        );
    });

    it('removes paraphrased exploration map header and creature token dump', () => {
        const text = `Reaching the bottom of the staircase, Bar finds himself at the threshold of a narrow, dimly lit corridor.

The current exploration map shows the following:

- entry-chamber <-> kobold-lair
- entry-chamber <-> goblin-hall
- descent-stairs <-> goblin-hall

Map creature tokens (icons on the player map):

- entry-chamber ("Entry Chamber"): chamber [room, discovered] (entityId: entry-chamber-room-entry-chamber)
- kobold-lair ("Kobold Lair"): Kobold ×3 (entityId: kobold)`;
        expect(stripLeakedScenePromptForDisplay(text)).toBe(
            `Reaching the bottom of the staircase, Bar finds himself at the threshold of a narrow, dimly lit corridor.`
        );
    });

    it('keeps normal narration text untouched', () => {
        const text = 'A cracked altar stands in the middle of the room.';
        expect(stripLeakedScenePromptForDisplay(text)).toBe(text);
    });
});
