import { describe, expect, it } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from './gameConstants';

describe('Tank Battle idle timeout constants', () => {
    it('uses a presence grace longer than a short phone lock / tab switch', () => {
        expect(TANK_BATTLE_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS).toBeGreaterThanOrEqual(60_000);
        expect(TANK_BATTLE_CONSTANTS.IDLE_PRESENCE_WARN_MS).toBeLessThan(
            TANK_BATTLE_CONSTANTS.IDLE_PRESENCE_TIMEOUT_MS
        );
    });

    it('does not define action idle (camping / cover sends no control edges)', () => {
        expect('IDLE_ACTION_TIMEOUT_MS' in TANK_BATTLE_CONSTANTS).toBe(false);
    });
});
