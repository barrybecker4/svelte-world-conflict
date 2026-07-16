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

    it('keeps conversational OOC map answers about no-passage directions', () => {
        const text =
            'West has no passage from this room on the map — that is correct, not a bug. The open corridor leads east toward the Guardian Hall.';
        expect(stripLeakedScenePromptForDisplay(text)).toBe(text);
    });

    it('keeps OOC direction answers that use West: no passage phrasing without dump markers', () => {
        const text =
            'West: no passage on the map from here. East is open toward Guardian Hall. Your memory of a west corridor does not match the current room.';
        expect(stripLeakedScenePromptForDisplay(text)).toBe(text);
    });

    it('keeps prose when a COMPASS NAV dump is the whole message prefix with explanation after', () => {
        const text = `COMPASS NAV (matches player map buttons — same-level horizontal travel only):
 west: no passage — solid wall or dead-end within this room; do not describe as an exit, door, or route
 east: open → guardian-hall (Guardian Hall) [map button active]

West is not open from this room; the corridor leads east to the Guardian Hall.`;
        expect(stripLeakedScenePromptForDisplay(text)).toBe(
            'West is not open from this room; the corridor leads east to the Guardian Hall.'
        );
    });

    it('removes inline map prompt leak appended to narration on the same line', () => {
        const text = `The room is dominated by a massive fungal growth, its tendrils stretching up towards the ceiling like ghostly fingers. The air is thick with the smell of decay, and the sound of scuttling creatures echoes up from the depths. <Fungus Grove> MAP CREATURE TOKENS AT PARTY ROOM: - None MAP CREATURE TOKENS: - Fungus Grove: Zombie ×2 (entityId: zombie)
- Fungus Grove: Zombie [monster, active] (entityId: fungus-grove-monster-1)
ROOM EXITS FROM PARTY POSITION: Current room: fungus-grove (Fungus Grove)
Passable exits: south → beast-pens (Beast Pens) [open] — to move: movement { "steps": ["s"] }`;
        expect(stripLeakedScenePromptForDisplay(text)).toBe(
            'The room is dominated by a massive fungal growth, its tendrils stretching up towards the ceiling like ghostly fingers. The air is thick with the smell of decay, and the sound of scuttling creatures echoes up from the depths.'
        );
    });

    it('removes inline validated move JSON appended to narration', () => {
        const text =
            'Do you proceed into the hidden passage, or do you explore the main corridor further? Validated Move: { "movement": { "steps": ["e"], "destinationRoomId": "trapped-corridor-east" }, "rolls":}';
        expect(stripLeakedScenePromptForDisplay(text)).toBe(
            'Do you proceed into the hidden passage, or do you explore the main corridor further?'
        );
    });

    it('removes validated move and authoritative beat plan leak', () => {
        const text = `As the combat rages on, the mysterious figure watches from the shadows, its twisted form seeming to shift and writhe like a living thing. The air around it seems to ripple and distort, as if reality itself is being warped by its presence. The party can feel a malevolent energy emanating from it, and they know that they need to eliminate it if they hope to survive.

Validated Move: None

Authoritative Player Beat Plan:
{
 "movement": {
 "status": "none"
 },
 "rolls":}


Action`;
        expect(stripLeakedScenePromptForDisplay(text)).toBe(
            'As the combat rages on, the mysterious figure watches from the shadows, its twisted form seeming to shift and writhe like a living thing. The air around it seems to ripple and distort, as if reality itself is being warped by its presence. The party can feel a malevolent energy emanating from it, and they know that they need to eliminate it if they hope to survive.'
        );
    });
});
