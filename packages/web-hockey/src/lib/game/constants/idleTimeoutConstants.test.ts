import { describe, expect, it } from 'vitest';
import { WEB_HOCKEY_CONSTANTS } from './gameConstants';

describe('Web Hockey idle timeout constants', () => {
    it('uses a presence grace longer than a short phone lock / tab switch', () => {
        expect(WEB_HOCKEY_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS).toBeGreaterThanOrEqual(60_000);
        expect(WEB_HOCKEY_CONSTANTS.IDLE_PRESENCE_WARN_MS).toBeLessThan(WEB_HOCKEY_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS);
    });

    it('does not define action idle (defending without a held pointer is valid)', () => {
        expect('IDLE_ACTION_TIMEOUT_MS' in WEB_HOCKEY_CONSTANTS).toBe(false);
    });
});
