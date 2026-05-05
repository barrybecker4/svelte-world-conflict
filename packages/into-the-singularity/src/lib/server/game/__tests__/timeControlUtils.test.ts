import { describe, it, expect, vi } from 'vitest';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { processDaysWithEndYearCheck } from '../loop/timeControlUtils';
import type { GameLoop } from '../loop/GameLoop';

describe('processDaysWithEndYearCheck', () => {
    it('processes all requested days when no end year', () => {
        const processDayTick = vi.fn();
        const loop = {
            processDayTick,
            getState: () => ({
                config: { endCondition: { type: 'lastPlayerStanding' } },
                currentDate: new Date('2030-01-01')
            })
        } as unknown as GameLoop;
        processDaysWithEndYearCheck(loop, 5, undefined, new RandomNumberGenerator('time-control-utils-1'));
        expect(processDayTick).toHaveBeenCalledTimes(5);
    });

    it('stops at end year when condition is reached', () => {
        let day = 30;
        const processDayTick = vi.fn(() => {
            day++;
        });
        const loop = {
            processDayTick,
            getState: () => ({
                config: { endCondition: { type: 'endYear', year: 2035 } },
                currentDate: new Date(2034, 11, day)
            })
        } as unknown as GameLoop;
        processDaysWithEndYearCheck(loop, 10, undefined, new RandomNumberGenerator('time-control-utils-2'));
        expect(processDayTick).toHaveBeenCalledTimes(2);
    });
});
