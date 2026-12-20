import { describe, expect, it } from 'vitest';
import { SPLASH_CONSTANTS } from './gameConstants';

describe('Splash idle timeout constants', () => {
    it('uses a presence grace longer than a short phone lock / tab switch', () => {
        expect(SPLASH_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS).toBeGreaterThanOrEqual(60_000);
        expect(SPLASH_CONSTANTS.IDLE_PRESENCE_WARN_MS).toBeLessThan(
            SPLASH_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS
        );
    });

    it('does not define action idle (watching without painting is valid)', () => {
        expect('IDLE_ACTION_TIMEOUT_MS' in SPLASH_CONSTANTS).toBe(false);
    });
});
