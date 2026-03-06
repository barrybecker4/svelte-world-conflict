const WAITING_ROOM_POLL_MILLISECONDS = 2000;

export function startWaitingRoomPolling(refresh: () => Promise<void>): () => void {
    let active = true;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    async function runNextPoll(): Promise<void> {
        if (!active) return;

        await refresh();
        if (!active) return;

        timeoutId = setTimeout(() => {
            void runNextPoll();
        }, WAITING_ROOM_POLL_MILLISECONDS);
    }

    timeoutId = setTimeout(() => {
        void runNextPoll();
    }, WAITING_ROOM_POLL_MILLISECONDS);

    return () => {
        active = false;
        if (timeoutId == null) return;
        clearTimeout(timeoutId);
        timeoutId = null;
    };
}
