import { describe, expect, it } from 'vitest';
import {
    EXPERIMENTAL_UNIT_TYPES,
    experimentalAttackPulseDurationSec,
    isExperimentalUnitType,
    shouldTriggerAttackPulse
} from '#lib/renderer/core/experimentalUnits.js';

describe('experimental unit helpers', () => {
    it('recognizes the three experimental types', () => {
        expect(EXPERIMENTAL_UNIT_TYPES.size).toBe(3);
        expect(isExperimentalUnitType('plasmaEngine')).toBe(true);
        expect(isExperimentalUnitType('tank')).toBe(false);
    });

    it('uses a longer pulse for the howitzer', () => {
        expect(experimentalAttackPulseDurationSec('infernalHowitzer')).toBeGreaterThan(
            experimentalAttackPulseDurationSec('plasmaEngine')
        );
    });

    it('does not fire an attack pulse on first sync', () => {
        expect(shouldTriggerAttackPulse(null, 12)).toBe(false);
        expect(shouldTriggerAttackPulse(0, 12)).toBe(true);
        expect(shouldTriggerAttackPulse(12, 11)).toBe(false);
    });
});
