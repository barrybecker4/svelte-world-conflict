import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGameConnectionPoller } from '../connection/gameConnectionPoller';

describe('gameConnectionPoller', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('schedules polls and stops cleanly', async () => {
        const callback = vi.fn(async () => {});
        const poller = createGameConnectionPoller(callback);

        poller.start(1000);
        await vi.advanceTimersByTimeAsync(1000);
        expect(callback).toHaveBeenCalledTimes(1);

        poller.stop();
        await vi.advanceTimersByTimeAsync(5000);
        expect(callback).toHaveBeenCalledTimes(1);
    });

    it('does not run overlapping polls', async () => {
        let resolvePoll: () => void = () => {};
        const callback = vi.fn(
            () =>
                new Promise<void>((resolve) => {
                    resolvePoll = resolve;
                })
        );
        const poller = createGameConnectionPoller(callback);

        poller.start(1000);
        await vi.advanceTimersByTimeAsync(1000);
        expect(callback).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(3000);
        expect(callback).toHaveBeenCalledTimes(1);

        resolvePoll();
        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(1000);
        expect(callback).toHaveBeenCalledTimes(2);
    });

    it('refreshes once without scheduling when inactive', async () => {
        const callback = vi.fn(async () => {});
        const poller = createGameConnectionPoller(callback);

        await poller.refreshNow();
        expect(callback).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(5000);
        expect(callback).toHaveBeenCalledTimes(1);
    });
});
