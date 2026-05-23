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

    it('keeps normal narration text untouched', () => {
        const text = 'A cracked altar stands in the middle of the room.';
        expect(stripLeakedScenePromptForDisplay(text)).toBe(text);
    });
});
