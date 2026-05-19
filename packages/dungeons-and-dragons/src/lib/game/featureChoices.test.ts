import { describe, it, expect } from 'vitest';
import { resolveStarterFeature } from './featureChoices';

describe('resolveStarterFeature', () => {
    const rng = () => 0;

    it('resolves fighter fighting style', () => {
        expect(resolveStarterFeature('Fighting Style', { charClass: 'Fighter' }, rng)).toBe(
            'Fighting Style: Archery'
        );
    });

    it('resolves dragonborn ancestry', () => {
        expect(resolveStarterFeature('Draconic Ancestry', { race: 'Dragonborn' }, rng)).toBe(
            'Draconic Ancestry: Black'
        );
    });

    it('resolves ranger choices', () => {
        expect(resolveStarterFeature('Favored Enemy', { charClass: 'Ranger' }, rng)).toBe(
            'Favored Enemy: Aberrations'
        );
        expect(resolveStarterFeature('Natural Explorer', { charClass: 'Ranger' }, rng)).toBe(
            'Natural Explorer: Arctic'
        );
    });

    it('resolves rogue expertise with two skills', () => {
        const feat = resolveStarterFeature('Expertise', { charClass: 'Rogue' }, rng);
        expect(feat).toMatch(/^Expertise: .+, .+$/);
    });

    it('resolves subclass features for casters', () => {
        expect(resolveStarterFeature('Divine Domain', { charClass: 'Cleric' }, rng)).toBe(
            'Divine Domain: Knowledge'
        );
        expect(resolveStarterFeature('Sorcerous Origin', { charClass: 'Sorcerer' }, rng)).toBe(
            'Sorcerous Origin: Draconic Bloodline'
        );
        expect(resolveStarterFeature('Otherworldly Patron', { charClass: 'Warlock' }, rng)).toBe(
            'Otherworldly Patron: The Archfey'
        );
    });

    it('leaves unrelated features unchanged', () => {
        expect(resolveStarterFeature('Rage', { charClass: 'Barbarian' }, rng)).toBe('Rage');
    });
});
