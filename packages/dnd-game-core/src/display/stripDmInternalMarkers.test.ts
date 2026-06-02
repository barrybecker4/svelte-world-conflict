import { describe, expect, it } from 'vitest';
import { stripDmInternalMarkers } from './stripDmInternalMarkers';

describe('stripDmInternalMarkers', () => {
    it('removes BEGIN combat blocks, enemy rosters, and SERVER ROLL lines', () => {
        const text = `Fifi hesitates, her hand on the hilt of her sword. she whispers, her voice barely audible over the gentle lapping of the water against the shore. <BEGIN COMBAT> Enemies: * 1x Giant Centipede (hidden beneath the water lilies)
* 1x Twisted Plant (emerging from the shadows near the pool) <BEGIN SENSE MOTION CHECK>
SERVER ROLL: 14
Fifi's keen senses pick up on the subtle vibrations in the water, hinting at the presence of the giant centipede lurking beneath the water lilies.`;

        expect(stripDmInternalMarkers(text)).toBe(
            `Fifi hesitates, her hand on the hilt of her sword. she whispers, her voice barely audible over the gentle lapping of the water against the shore.

Fifi's keen senses pick up on the subtle vibrations in the water, hinting at the presence of the giant centipede lurking beneath the water lilies.`
        );
    });

    it('strips standalone SERVER ROLL lines', () => {
        const text = `The blade bites deep.\nSERVER ROLL: 18 (hit)\nBlood wells along the wound.`;
        expect(stripDmInternalMarkers(text)).toBe(
            'The blade bites deep.\n\nBlood wells along the wound.'
        );
    });

    it('strips bare BEGIN without a payload', () => {
        const text =
            'They settle in for the night. <BEGIN> <Fifi (Half-Orc Rogue, slot 1) / action> check the perimeter.';
        expect(stripDmInternalMarkers(text)).toBe(
            'They settle in for the night. <Fifi (Half-Orc Rogue, slot 1) / action> check the perimeter.'
        );
    });

    it('leaves normal narration unchanged', () => {
        const text = 'Torches gutter in the east passage as the party advances.';
        expect(stripDmInternalMarkers(text)).toBe(text);
    });
});
