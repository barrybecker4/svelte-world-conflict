import { describe, expect, it } from 'vitest';
import { SNAKE_CONSTANTS } from './gameConstants';

describe('Snake idle timeout constants', () => {
    it('uses a presence grace longer than a short phone lock / tab switch', () => {
        expect(SNAKE_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS).toBeGreaterThanOrEqual(60_000);
        expect(SNAKE_CONSTANTS.IDLE_PRESENCE_WARN_MS).toBeLessThan(SNAKE_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS);
    });

    it('does not define action idle (straight-line play sends no turns)', () => {
        expect('IDLE_ACTION_TIMEOUT_MS' in SNAKE_CONSTANTS).toBe(false);
    });
});
