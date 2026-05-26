import { describe, expect, it } from 'vitest';
import { sanitizeDmNarrationForPlayers } from './sanitizeDmNarrationForPlayers';

describe('sanitizeDmNarrationForPlayers', () => {
    it('strips image tags, internal markers, and scene leaks', () => {
        const text = `Fifi waits at the shore. <BEGIN COMBAT> Enemies: * 1x Giant Centipede
SERVER ROLL: 14
Fifi hears something stir.

<IMAGE>{"prompt":"moonlit shore"}</IMAGE>

pc-0 (Fifi): Female human fighter; fixed face and full-body outfit as in the portrait.

Current Exploration Map:
 Locations:`;

        expect(sanitizeDmNarrationForPlayers(text)).toBe(`Fifi waits at the shore.

Fifi hears something stir.`);
    });
});
