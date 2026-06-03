import { describe, it, expect } from 'vitest';
import { CHARACTER_CLASSES, CHARACTER_RACES } from '../characterOptions';
import { startingFeatures, startingLanguages } from './characterLoadouts';
import { featureExplanation, hasFeatureExplanation } from './featureDescriptions';

describe('featureDescriptions', () => {
    it('covers every starter feature and racial language', () => {
        const names = new Set<string>();
        for (const race of CHARACTER_RACES) {
            for (const charClass of CHARACTER_CLASSES) {
                for (const feat of startingFeatures(charClass, race)) {
                    names.add(feat);
                }
            }
            for (const lang of startingLanguages(race)) {
                if (lang.toLowerCase() !== 'common') {
                    names.add(lang);
                }
            }
        }

        const missing = [...names].filter((n) => !hasFeatureExplanation(n));
        expect(missing, `missing tooltips: ${missing.join(', ')}`).toEqual([]);
    });

    it('returns known text for Rage', () => {
        expect(featureExplanation('Rage')).toContain('Barbarian');
    });

    it('describes a specific fighting style', () => {
        expect(featureExplanation('Fighting Style: Defense')).toContain('+1 bonus to AC');
    });

    it('describes resolved choice features without choose/choice wording', () => {
        expect(featureExplanation('Draconic Ancestry: Red')).toContain('fire');
        expect(featureExplanation('Favored Enemy: Undead')).toContain('undead');
        expect(featureExplanation('Natural Explorer: Forest')).toContain('forest');
        expect(featureExplanation('Expertise: Stealth, Perception')).toContain('Stealth and Perception');

        for (const text of [
            featureExplanation('Draconic Ancestry: Red'),
            featureExplanation('Favored Enemy: Undead'),
            featureExplanation('Expertise: Stealth, Perception')
        ]) {
            expect(text.toLowerCase()).not.toMatch(/\bchoose\b|\bchoice\b/);
        }
    });
});
