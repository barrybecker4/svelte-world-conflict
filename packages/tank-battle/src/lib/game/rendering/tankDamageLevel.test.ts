import { describe, expect, it } from 'vitest';
import { getTankDamageLevel } from './tankDamageLevel';

describe('getTankDamageLevel', () => {
    const maxHealth = 100;

    it('returns healthy at 50% or above', () => {
        expect(getTankDamageLevel(100, maxHealth)).toBe('healthy');
        expect(getTankDamageLevel(50, maxHealth)).toBe('healthy');
    });

    it('returns damaged below 50% and at or above 25%', () => {
        expect(getTankDamageLevel(49, maxHealth)).toBe('damaged');
        expect(getTankDamageLevel(25, maxHealth)).toBe('damaged');
    });

    it('returns critical below 25%', () => {
        expect(getTankDamageLevel(24, maxHealth)).toBe('critical');
        expect(getTankDamageLevel(0, maxHealth)).toBe('critical');
    });
});
