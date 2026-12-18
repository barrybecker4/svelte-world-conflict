import { describe, expect, it } from 'vitest';
import { SPACE_WAR_CONSTANTS } from './gameConstants';

describe('Space War idle timeout constants', () => {
    it('uses a presence grace longer than a short phone lock / tab switch', () => {
        expect(SPACE_WAR_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS).toBeGreaterThanOrEqual(60_000);
        expect(SPACE_WAR_CONSTANTS.IDLE_PRESENCE_WARN_MS).toBeLessThan(
            SPACE_WAR_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS
        );
    });

    it('does not define action idle (coasting / orbiting sends no control edges)', () => {
        expect('IDLE_ACTION_TIMEOUT_MS' in SPACE_WAR_CONSTANTS).toBe(false);
    });
});
