import { describe, expect, it } from 'vitest';
import type { SnakeEntity } from '#lib/game/entities/gameTypes.js';
import { formatCountdownText, isPlayerSpectating } from './phaseUi';

function snake(alive: boolean): SnakeEntity {
    return { alive } as SnakeEntity;
}

describe('phaseUi', () => {
    it('detects spectating only for a dead local snake', () => {
        const snakes = { 0: snake(false), 1: snake(true) };

        expect(isPlayerSpectating(null, snakes)).toBe(false);
        expect(isPlayerSpectating(0, snakes)).toBe(true);
        expect(isPlayerSpectating(1, snakes)).toBe(false);
        expect(isPlayerSpectating(2, snakes)).toBe(false);
    });

    it('formats interstitial copy', () => {
        expect(formatCountdownText('interstitial', 10)).toBe('Next round…');
    });
});
