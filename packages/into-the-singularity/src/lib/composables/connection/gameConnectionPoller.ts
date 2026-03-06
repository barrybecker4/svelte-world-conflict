export interface GameConnectionPoller {
    start: (delayMilliseconds: number) => void;
    stop: () => void;
    refreshNow: () => Promise<void>;
}

export function createGameConnectionPoller(
    callback: () => Promise<void>
): GameConnectionPoller {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let delayMilliseconds = 0;
    let active = false;
    let running = false;

    function clearScheduledPoll(): void {
        if (timeoutId == null) return;
        clearTimeout(timeoutId);
        timeoutId = null;
    }

    function scheduleNextPoll(): void {
        if (!active || running) return;

        clearScheduledPoll();
        timeoutId = setTimeout(() => {
            void runPoll(true);
        }, delayMilliseconds);
    }

    async function runPoll(shouldReschedule: boolean): Promise<void> {
        if (running) return;

        clearScheduledPoll();
        running = true;
        try {
            await callback();
        } finally {
            running = false;
            if (!shouldReschedule) return;
            scheduleNextPoll();
        }
    }

    return {
        start(nextDelayMilliseconds: number): void {
            active = true;
            delayMilliseconds = nextDelayMilliseconds;
            scheduleNextPoll();
        },
        stop(): void {
            active = false;
            clearScheduledPoll();
        },
        refreshNow(): Promise<void> {
            return runPoll(active);
        }
    };
}
