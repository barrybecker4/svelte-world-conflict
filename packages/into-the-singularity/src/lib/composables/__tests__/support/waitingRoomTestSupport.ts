import { vi } from 'vitest';

interface WaitingRoomMocks {
    fetchWaitingRoomGame: ReturnType<typeof vi.fn>;
    startWaitingRoomGame: ReturnType<typeof vi.fn>;
    leaveWaitingRoomGame: ReturnType<typeof vi.fn>;
    loadWaitingRoomCreator: ReturnType<typeof vi.fn>;
    clearWaitingRoomCreator: ReturnType<typeof vi.fn>;
    logger: {
        warn: ReturnType<typeof vi.fn>;
        error: ReturnType<typeof vi.fn>;
    };
    socketInstances: unknown[];
}

export function resetWaitingRoomMocks(mocks: WaitingRoomMocks): void {
    mocks.fetchWaitingRoomGame.mockReset();
    mocks.startWaitingRoomGame.mockReset();
    mocks.leaveWaitingRoomGame.mockReset();
    mocks.loadWaitingRoomCreator.mockReset();
    mocks.clearWaitingRoomCreator.mockReset();
    mocks.logger.warn.mockReset();
    mocks.logger.error.mockReset();
    mocks.socketInstances.length = 0;
}

export function installCustomEventStub(): void {
    vi.stubGlobal(
        'CustomEvent',
        class CustomEvent<T> {
            detail: T;

            constructor(_name: string, init: { detail: T }) {
                this.detail = init.detail;
            }
        }
    );
}
