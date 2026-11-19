import { describe, expect, it } from 'vitest';
import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { respawnProgressPercent } from '#lib/client/gameSession/spaceWarSession.js';

describe('respawnProgressPercent', () => {
    const delaySec = 3;
    const totalTicks = delaySec * SPACE_WAR_CONSTANTS.TICK_RATE_HZ;

    it('starts at 0 when just destroyed', () => {
        expect(respawnProgressPercent(totalTicks, delaySec)).toBe(0);
    });

    it('reaches 100 when timer expires', () => {
        expect(respawnProgressPercent(0, delaySec)).toBe(100);
    });

    it('reports midpoint progress at half delay', () => {
        expect(respawnProgressPercent(totalTicks / 2, delaySec)).toBe(50);
    });
});
