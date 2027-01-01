import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GameStateStore, RECORD_KEY_PREFIX } from './GameStateStore';

const GAME_ID = 'game1';
const RECORD_KEY = `${RECORD_KEY_PREFIX}${GAME_ID}`;
const META_KEY = `${RECORD_KEY}_meta`;

function stateUrl(path = '/state', gameId = GAME_ID): string {
    return `https://example.com${path}?gameId=${gameId}`;
}

// Mock DurableObjectStorage
class MockDurableObjectStorage {
    private storage: Map<string, any> = new Map();

    async get<T = unknown>(key: string): Promise<T | undefined> {
        return this.storage.get(key) as T | undefined;
    }

    async put(key: string, value: any): Promise<void> {
        this.storage.set(key, value);
    }

    async delete(key: string): Promise<boolean> {
        return this.storage.delete(key);
    }

    alarmAt: number | null = null;

    async list<T = unknown>({ prefix }: { prefix: string }): Promise<Map<string, T>> {
        return new Map([...this.storage].filter(([key]) => key.startsWith(prefix)) as [string, T][]);
    }

    async getAlarm(): Promise<number | null> {
        return this.alarmAt;
    }

    async setAlarm(when: number): Promise<void> {
        this.alarmAt = when;
    }

    // Helper for testing
    clear(): void {
        this.storage.clear();
    }
}

describe('GameStateStore', () => {
    let storage: MockDurableObjectStorage;
    let gameStateStore: GameStateStore;

    beforeEach(() => {
        storage = new MockDurableObjectStorage();
        gameStateStore = new GameStateStore(storage as any);
    });

    describe('handleRequest - OPTIONS', () => {
        it('should handle OPTIONS request with CORS headers', async () => {
            const request = new Request(stateUrl(), {
                method: 'OPTIONS'
            });

            const response = await gameStateStore.handleRequest(request);

            expect(response.status).toBe(200);
            const headers = Object.fromEntries((response.headers as Headers).entries());
            expect(headers['access-control-allow-origin']).toBe('*');
            expect(headers['access-control-allow-methods']).toContain('OPTIONS');
        });
    });

    describe('handleRequest - GET', () => {
        it('should return 400 when gameId is missing', async () => {
            const request = new Request('https://example.com/state', { method: 'GET' });
            const response = await gameStateStore.handleRequest(request);
            expect(response.status).toBe(400);
            const data = await response.json();
            expect(data.error).toBe('Missing gameId');
        });

        it('should return game record when it exists', async () => {
            const gameRecord = { id: 'game1', state: 'active', lastUpdateAt: 1000 };
            await storage.put(RECORD_KEY, gameRecord);

            const request = new Request(stateUrl(), {
                method: 'GET'
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(200);
            expect(data.gameRecord).toEqual(gameRecord);
        });

        it('should return 404 when game record does not exist', async () => {
            const request = new Request(stateUrl(), {
                method: 'GET'
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(404);
            expect(data.error).toBe('Game record not found');
        });

        it('should include CORS headers in GET response', async () => {
            const gameRecord = { id: 'game1' };
            await storage.put(RECORD_KEY, gameRecord);

            const request = new Request(stateUrl(), {
                method: 'GET'
            });

            const response = await gameStateStore.handleRequest(request);
            const headers = Object.fromEntries((response.headers as Headers).entries());

            expect(headers['access-control-allow-origin']).toBe('*');
            expect(headers['content-type']).toBe('application/json');
        });

        it('should return only lastUpdateAt when meta=1 (avoids loading full record)', async () => {
            const gameRecord = { id: 'game1', state: 'active', lastUpdateAt: 12345 };
            await storage.put(RECORD_KEY, gameRecord);
            await storage.put(META_KEY, { lastUpdateAt: 12345 });

            const request = new Request(stateUrl() + '&meta=1', {
                method: 'GET'
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(200);
            expect(data.lastUpdateAt).toBe(12345);
            expect(data.gameRecord).toBeUndefined();
        });

        it('should return 404 for GET meta=1 when record does not exist', async () => {
            const request = new Request(stateUrl() + '&meta=1', {
                method: 'GET'
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(404);
            expect(data.error).toBe('Game record not found');
        });
    });

    describe('handleRequest - PUT', () => {
        it('should store game record on first write', async () => {
            const gameRecord = { id: 'game1', state: 'active' };
            const request = new Request(stateUrl(), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameRecord })
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(200);
            expect(data.success).toBe(true);
            expect(data.lastUpdateAt).toBeDefined();
            expect(typeof data.lastUpdateAt).toBe('number');

            const stored = await storage.get(RECORD_KEY);
            expect(stored).toMatchObject(gameRecord);
            expect(stored.lastUpdateAt).toBe(data.lastUpdateAt);

            const meta = await storage.get(META_KEY);
            expect(meta).toEqual({ lastUpdateAt: data.lastUpdateAt });
        });

        it('should preserve existing lastUpdateAt on first write if provided', async () => {
            const gameRecord = { id: 'game1', state: 'active', lastUpdateAt: 5000 };
            const request = new Request(stateUrl(), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameRecord })
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(200);
            expect(data.lastUpdateAt).toBe(5000);

            const stored = await storage.get(RECORD_KEY);
            expect(stored.lastUpdateAt).toBe(5000);
        });

        it('should update lastUpdateAt on subsequent writes', async () => {
            const initialRecord = { id: 'game1', state: 'active', lastUpdateAt: 1000 };
            await storage.put(RECORD_KEY, initialRecord);

            const updatedRecord = { id: 'game1', state: 'updated' };
            const request = new Request(stateUrl(), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameRecord: updatedRecord })
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(200);
            expect(data.lastUpdateAt).toBeGreaterThan(1000);

            const stored = await storage.get(RECORD_KEY);
            expect(stored.lastUpdateAt).toBe(data.lastUpdateAt);
        });

        it('should reject PUT with version conflict', async () => {
            const existingRecord = { id: 'game1', state: 'active', lastUpdateAt: 2000 };
            await storage.put(RECORD_KEY, existingRecord);
            await storage.put(META_KEY, { lastUpdateAt: 2000 });

            const updatedRecord = { id: 'game1', state: 'updated' };
            const request = new Request(stateUrl(), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    gameRecord: updatedRecord,
                    expectedLastUpdateAt: 1000 // Older than existing (2000)
                })
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(409);
            expect(data.error).toBe('Version conflict');
            expect(data.expectedLastUpdateAt).toBe(1000);
            expect(data.actualLastUpdateAt).toBe(2000);

            // Record should not be updated
            const stored = await storage.get(RECORD_KEY);
            expect(stored.lastUpdateAt).toBe(2000);
        });

        it('should accept PUT when expected version matches', async () => {
            const existingRecord = { id: 'game1', state: 'active', lastUpdateAt: 2000 };
            await storage.put(RECORD_KEY, existingRecord);
            await storage.put(META_KEY, { lastUpdateAt: 2000 });

            const updatedRecord = { id: 'game1', state: 'updated' };
            const request = new Request(stateUrl(), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    gameRecord: updatedRecord,
                    expectedLastUpdateAt: 2000 // Matches existing
                })
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(200);
            expect(data.success).toBe(true);
        });

        it('should accept PUT when expected version is newer (optimistic lock)', async () => {
            const existingRecord = { id: 'game1', state: 'active', lastUpdateAt: 1000 };
            await storage.put(RECORD_KEY, existingRecord);
            await storage.put(META_KEY, { lastUpdateAt: 1000 });

            const updatedRecord = { id: 'game1', state: 'updated' };
            const request = new Request(stateUrl(), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    gameRecord: updatedRecord,
                    expectedLastUpdateAt: 2000 // Newer than existing (1000) - should accept
                })
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(200);
            expect(data.success).toBe(true);
        });

        it('should reject PUT without gameRecord', async () => {
            const request = new Request(stateUrl(), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({})
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(400);
            expect(data.error).toBe('Missing gameRecord');
        });

        it('should reject PUT with non-object gameRecord', async () => {
            const request = new Request(stateUrl(), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameRecord: 'not-an-object' })
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(400);
            expect(data.error).toBe('Missing gameRecord');
        });

        it('should handle PUT when existing record has no lastUpdateAt', async () => {
            const existingRecord = { id: 'game1', state: 'active' }; // No lastUpdateAt
            await storage.put(RECORD_KEY, existingRecord);

            const updatedRecord = { id: 'game1', state: 'updated' };
            const request = new Request(stateUrl(), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    gameRecord: updatedRecord,
                    expectedLastUpdateAt: 1000
                })
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            // Should succeed since existing has no lastUpdateAt
            expect(response.status).toBe(200);
            expect(data.success).toBe(true);
        });
    });

    describe('handleRequest - DELETE', () => {
        it('should delete game record', async () => {
            const gameRecord = { id: 'game1', state: 'active' };
            await storage.put(RECORD_KEY, gameRecord);

            const request = new Request(stateUrl(), {
                method: 'DELETE'
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(200);
            expect(data.success).toBe(true);

            const stored = await storage.get(RECORD_KEY);
            expect(stored).toBeUndefined();
            const meta = await storage.get(META_KEY);
            expect(meta).toBeUndefined();
        });

        it('should succeed deleting non-existent record', async () => {
            const request = new Request(stateUrl(), {
                method: 'DELETE'
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(200);
            expect(data.success).toBe(true);
        });

        it('should include CORS headers in DELETE response', async () => {
            const request = new Request(stateUrl(), {
                method: 'DELETE'
            });

            const response = await gameStateStore.handleRequest(request);
            const headers = Object.fromEntries((response.headers as Headers).entries());

            expect(headers['access-control-allow-origin']).toBe('*');
        });
    });

    describe('handleRequest - delayed DELETE', () => {
        const NOW = 1_000_000;

        function put(gameRecord: object, gameId = GAME_ID) {
            return gameStateStore.handleRequest(
                new Request(stateUrl('/state', gameId), { method: 'PUT', body: JSON.stringify({ gameRecord }) })
            );
        }

        function deleteAfter(delayMs: number, gameId = GAME_ID) {
            return gameStateStore.handleRequest(
                new Request(`${stateUrl('/state', gameId)}&delayMs=${delayMs}`, { method: 'DELETE' })
            );
        }

        beforeEach(() => {
            vi.useFakeTimers({ now: NOW });
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('keeps the record readable until the delay has passed', async () => {
            await put({ status: 'COMPLETED' });
            await deleteAfter(5000);

            const response = await gameStateStore.handleRequest(new Request(stateUrl()));

            expect(response.status).toBe(200);
            expect(storage.alarmAt).toBe(NOW + 5000);
        });

        it('removes only expired records and re-arms for the next one', async () => {
            await put({ status: 'COMPLETED' });
            await put({ status: 'COMPLETED' }, 'game2');
            await deleteAfter(5000);
            await deleteAfter(9000, 'game2');

            vi.setSystemTime(NOW + 5000);
            storage.alarmAt = null;
            await gameStateStore.purgeExpired();

            expect(await storage.get(RECORD_KEY)).toBeUndefined();
            expect(await storage.get(META_KEY)).toBeUndefined();
            expect(await storage.get(`${RECORD_KEY_PREFIX}game2`)).toBeDefined();
            expect(storage.alarmAt).toBe(NOW + 9000);
        });

        it('cancels the pending delete when the record is written again', async () => {
            await put({ status: 'COMPLETED' });
            await deleteAfter(5000);
            await put({ status: 'COMPLETED', rematchGameId: 'next' });

            vi.setSystemTime(NOW + 5000);
            await gameStateStore.purgeExpired();

            expect(await storage.get(RECORD_KEY)).toMatchObject({ rematchGameId: 'next' });
        });

        it('still rejects a stale write while the record is retained', async () => {
            await put({ status: 'COMPLETED' });
            await deleteAfter(5000);

            const response = await gameStateStore.handleRequest(
                new Request(stateUrl(), {
                    method: 'PUT',
                    body: JSON.stringify({ gameRecord: { status: 'ACTIVE' }, expectedLastUpdateAt: NOW - 1 })
                })
            );

            expect(response.status).toBe(409);
        });
    });

    describe('handleRequest - error handling', () => {
        it('should return 405 for unsupported method', async () => {
            const request = new Request(stateUrl(), {
                method: 'POST'
            });

            const response = await gameStateStore.handleRequest(request);
            const data = await response.json();

            expect(response.status).toBe(405);
            expect(data.error).toBe('Method not allowed');
        });

        it('should handle JSON parse errors gracefully', async () => {
            const request = new Request(stateUrl(), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: 'invalid json'
            });

            const response = await gameStateStore.handleRequest(request);

            expect(response.status).toBe(500);
            const data = await response.json();
            expect(data.error).toBe('Error processing request');
        });

        it('should handle storage errors gracefully', async () => {
            const errorStorage = {
                get: vi.fn().mockRejectedValue(new Error('Storage error')),
                put: vi.fn(),
                delete: vi.fn()
            };

            const store = new GameStateStore(errorStorage as any);
            const request = new Request(stateUrl(), {
                method: 'GET'
            });

            const response = await store.handleRequest(request);

            expect(response.status).toBe(500);
            const data = await response.json();
            expect(data.error).toBe('Error processing request');
        });
    });

    describe('concurrent requests for different games', () => {
        it('writes each record under its own gameId even when requests interleave', async () => {
            const ctrl = { release: () => {} };
            const delayedBody = new Promise<unknown>(resolve => {
                ctrl.release = () => resolve({ gameRecord: { gameId: 'gameA', players: ['a'] } });
            });
            // PUT for gameA whose body arrives late (the DO yields while reading it)
            const slowPut = {
                url: stateUrl('/state', 'gameA'),
                method: 'PUT',
                json: () => delayedBody
            } as unknown as Request;
            const putPromise = gameStateStore.handleRequest(slowPut);

            // Meanwhile a request for gameB starts and finishes
            await storage.put(`${RECORD_KEY_PREFIX}gameB`, { gameId: 'gameB', players: ['b'], lastUpdateAt: 1 });
            const getB = await gameStateStore.handleRequest(new Request(stateUrl('/state', 'gameB')));
            expect(getB.status).toBe(200);

            ctrl.release();
            expect((await putPromise).status).toBe(200);

            expect(await storage.get<any>(`${RECORD_KEY_PREFIX}gameA`)).toMatchObject({ gameId: 'gameA' });
            expect(await storage.get<any>(`${RECORD_KEY_PREFIX}gameB`)).toMatchObject({
                gameId: 'gameB',
                players: ['b']
            });
        });
    });
});
