import type { TickRoomDoStoragePort } from './types';

export interface FakeDoStorage extends TickRoomDoStoragePort {
    readonly data: Map<string, unknown>;
    putCount: number;
    getAlarmAt(): number | null;
}

/** In-memory Durable Object storage/alarm port for Tick Room Host unit tests. */
export function createFakeDoStorage(): FakeDoStorage {
    const data = new Map<string, unknown>();
    let alarmAt: number | null = null;
    let putCount = 0;

    return {
        data,
        get putCount() {
            return putCount;
        },
        getAlarmAt: () => alarmAt,
        async get<T>(key: string): Promise<T | undefined> {
            return data.get(key) as T | undefined;
        },
        async put(key: string, value: unknown): Promise<void> {
            putCount += 1;
            data.set(key, value);
        },
        async delete(key: string): Promise<void> {
            data.delete(key);
        },
        async getAlarm(): Promise<number | null> {
            return alarmAt;
        },
        async setAlarm(whenMs: number): Promise<void> {
            alarmAt = whenMs;
        },
        async deleteAlarm(): Promise<void> {
            alarmAt = null;
        }
    };
}
