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

    it('strips malformed image prompt JSON, pc stat JSON, and leaked map blocks', () => {
        const text = `Bar steps through the doorway together.

Fifi's eyes widen in alarm as skeletal figures emerge from the shadows.

{"prompt:A grand stone throne sits atop a raised dais, surrounded by a halo of flickering torches. Skeletal figures emerge from the shadows, their empty eye sockets fixed on the pair."}
pc-0: {"name": "Bar", "class": "cleric", "hp": 9, "ac": 15}
pc-1: {"name": "Fifi", "class": "sorcerer", "hp": 8, "ac": 12}

ROOM EXITS FROM PARTY POSITION (current room: sealed-doors):
Passable exits:
 none

Current Exposition Map:
Locations:
- barrow-approach: "Barrow Approach"
Connections:
- scorched-hills -> barrow-approach
Positions:
- slot 0 at sealed-doors`;

        expect(sanitizeDmNarrationForPlayers(text)).toBe(`Bar steps through the doorway together.

Fifi's eyes widen in alarm as skeletal figures emerge from the shadows.`);
    });

    it('strips leaked Current Room compass exit blocks', () => {
        const text = `Bar steps backward into the Guardian Hall.

Current Room: guardian-hall (Guardian Hall)
 north -> sealed-doors (Sealed Stone Doors) [open]
 east -> ash-antechamber (Ash Antechamber) [open]
 west -> fire-trap-corridor (Fire Trap Corridor) [open]`;

        expect(sanitizeDmNarrationForPlayers(text)).toBe(
            'Bar steps backward into the Guardian Hall.'
        );
    });
});
