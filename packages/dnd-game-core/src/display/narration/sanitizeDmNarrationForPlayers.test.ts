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

    it('strips bare BEGIN, angle-bracket turns, and [DM / system] from user-reported leak', () => {
        const text = `With that, the three of them settle in for the night, their minds racing with anticipation and excitement for the challenges ahead. <BEGIN> <Fifi (Half-Orc Rogue, slot 1) / action> check the perimeter of the campsite, making sure they haven't been ambushed.
[DM / system] Fifi gets up from her seat, her movements fluid and stealthy. She begins to circle the campsite, checking for any signs of ambush.`;

        expect(sanitizeDmNarrationForPlayers(text)).toBe(
            `With that, the three of them settle in for the night, their minds racing with anticipation and excitement for the challenges ahead.

Fifi gets up from her seat, her movements fluid and stealthy.

She begins to circle the campsite, checking for any signs of ambush.`
        );
    });

    it('formats long single-block narration into sentence paragraphs', () => {
        const wall =
            'Bari scans the forge room for traps. Fifi points at the pressure plates. Grimbold kneels to study the mechanism. Together they edge toward the east door.';
        expect(sanitizeDmNarrationForPlayers(wall)).toBe(
            'Bari scans the forge room for traps.\n\nFifi points at the pressure plates.\n\nGrimbold kneels to study the mechanism.\n\nTogether they edge toward the east door.'
        );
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

    it('strips leaked COMPASS NAV block and trailing Please proceed', () => {
        const text = `As Bari begins to descend the staircase, the air grows colder and the darkness seems to press in around her.

The COMPASS NAV indicates:

 north: no passage — solid wall or dead-end within this room; do not describe as an exit, door, or route
 south: open → ravine-stairs (Ravine Stairs) [map button active]
 east: no passage — solid wall or dead-end within this room; do not describe as an exit, door, or route
 west: open → entrance-chamber (Entrance Chamber)

Please proceed.`;

        expect(sanitizeDmNarrationForPlayers(text)).toBe(
            'As Bari begins to descend the staircase, the air grows colder and the darkness seems to press in around her.'
        );
    });
});
