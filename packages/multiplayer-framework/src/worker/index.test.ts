import { describe, it, expect, beforeEach, vi } from 'vitest';
import worker from './index';
import type { WorkerEnv } from './index';

// Mock the shared isLocalDevelopment function
vi.mock('../shared', async () => {
    const actual = await vi.importActual('../shared');
    return {
        ...actual,
        isLocalDevelopment: vi.fn((url?: URL | string) => {
            if (url instanceof URL) {
                return url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.port === '8787';
            }
            return false;
        })
    };
});

describe('Worker index', () => {
    let mockDurableObject: any;
    let mockDurableObjectNamespace: any;
    let mockSharedStateNamespace: any;
    let env: WorkerEnv;

    beforeEach(() => {
        // Mock Durable Object fetch response
        mockDurableObject = {
            fetch: vi.fn().mockResolvedValue(new Response('OK', { status: 200 }))
        };

        // Mock WebSocketServer DO namespace (per-game)
        mockDurableObjectNamespace = {
            idFromName: vi.fn((name: string) => {
                return { toString: () => `id-${name}` };
            }),
            get: vi.fn().mockReturnValue(mockDurableObject)
        };

        // Mock SharedGameState DO namespace (singleton for /state)
        mockSharedStateNamespace = {
            idFromName: vi.fn((name: string) => {
                return { toString: () => `id-${name}` };
            }),
            get: vi.fn().mockReturnValue(mockDurableObject)
        };

        env = {
            WEBSOCKET_SERVER: mockDurableObjectNamespace as any,
            SHARED_GAME_STATE: mockSharedStateNamespace as any
        };

        // Reset mocks before each test
        vi.clearAllMocks();
    });

    describe('CORS preflight', () => {
        it('should handle OPTIONS request with CORS headers', async () => {
            const request = new Request('https://example.com/websocket', {
                method: 'OPTIONS'
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);

            expect(response.status).toBe(200);
            const headers = Object.fromEntries((response.headers as Headers).entries());
            expect(headers['access-control-allow-origin']).toBe('*');
            expect(headers['access-control-allow-methods']).toContain('OPTIONS');
        });
    });

    describe('Health check', () => {
        it('should return health check response', async () => {
            const request = new Request('https://example.com/health', {
                method: 'GET'
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);
            const text = await response.text();

            expect(response.status).toBe(200);
            expect(text).toBe('WebSocket worker is healthy');
            expect(response.headers.get('Content-Type')).toBe('text/plain');
        });

        it('should include CORS headers in health check', async () => {
            const request = new Request('https://example.com/health', {
                method: 'GET'
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);
            const headers = Object.fromEntries((response.headers as Headers).entries());

            expect(headers['access-control-allow-origin']).toBe('*');
        });
    });

    describe('WebSocket routing', () => {
        it('should route /websocket requests to Durable Object', async () => {
            const request = new Request('https://example.com/websocket?gameId=game1', {
                method: 'GET',
                headers: { Upgrade: 'websocket' }
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);

            expect(mockDurableObjectNamespace.idFromName).toHaveBeenCalledWith('game1');
            expect(mockDurableObjectNamespace.get).toHaveBeenCalled();
            expect(mockDurableObject.fetch).toHaveBeenCalledWith(request);
        });

        it('should route /notify requests to Durable Object', async () => {
            const request = new Request('https://example.com/notify?gameId=game1', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameId: 'game1', message: { type: 'test' } })
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);

            expect(mockDurableObjectNamespace.idFromName).toHaveBeenCalledWith('game1');
            expect(mockDurableObject.fetch).toHaveBeenCalled();
        });

        it('should route /state requests to SharedGameState DO (singleton)', async () => {
            const request = new Request('https://example.com/state?gameId=game1', {
                method: 'GET'
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);

            expect(mockSharedStateNamespace.idFromName).toHaveBeenCalledWith('game-state');
            expect(mockSharedStateNamespace.get).toHaveBeenCalled();
            expect(mockDurableObject.fetch).toHaveBeenCalledWith(request);
            expect(mockDurableObjectNamespace.idFromName).not.toHaveBeenCalled();
        });
    });

    describe('GameId extraction', () => {
        it('should extract gameId from query parameter', async () => {
            const request = new Request('https://example.com/websocket?gameId=my-game', {
                method: 'GET'
            });

            await worker.fetch(request, env, {} as ExecutionContext);

            expect(mockDurableObjectNamespace.idFromName).toHaveBeenCalledWith('my-game');
        });

        it('should extract gameId from POST body for /notify', async () => {
            const request = new Request('https://example.com/notify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameId: 'body-game', message: { type: 'test' } })
            });

            await worker.fetch(request, env, {} as ExecutionContext);

            expect(mockDurableObjectNamespace.idFromName).toHaveBeenCalledWith('body-game');
        });

        it('should prefer query parameter over body for /notify', async () => {
            const request = new Request('https://example.com/notify?gameId=query-game', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameId: 'body-game', message: { type: 'test' } })
            });

            await worker.fetch(request, env, {} as ExecutionContext);

            expect(mockDurableObjectNamespace.idFromName).toHaveBeenCalledWith('query-game');
        });

        it('should return 400 when gameId is not provided', async () => {
            const request = new Request('https://example.com/websocket', {
                method: 'GET'
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);
            const data = await response.json();

            expect(response.status).toBe(400);
            expect(data.error).toContain('gameId');
            expect(mockDurableObjectNamespace.idFromName).not.toHaveBeenCalled();
        });

        it('should return 400 when POST body has no gameId', async () => {
            const request = new Request('https://example.com/notify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: { type: 'test' } })
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);

            expect(response.status).toBe(400);
            expect(mockDurableObjectNamespace.idFromName).not.toHaveBeenCalled();
        });

        it('should return 400 when POST body has invalid JSON and no query gameId', async () => {
            const request = new Request('https://example.com/notify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: 'invalid json'
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);

            expect(response.status).toBe(400);
            expect(mockDurableObjectNamespace.idFromName).not.toHaveBeenCalled();
        });

        it('should return 400 when POST /notify has gzip body and no query gameId', async () => {
            const request = new Request('https://example.com/notify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
                body: new Uint8Array([0x1f, 0x8b])
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);

            expect(response.status).toBe(400);
            expect(mockDurableObjectNamespace.idFromName).not.toHaveBeenCalled();
        });
    });

    describe('Location hint handling', () => {
        it('should use location hint for production URLs', async () => {
            const request = new Request('https://example.com/websocket?gameId=game1', {
                method: 'GET'
            });

            await worker.fetch(request, env, {} as ExecutionContext);

            // Should call get with locationHint in production
            expect(mockDurableObjectNamespace.get).toHaveBeenCalledWith(expect.anything(), { locationHint: 'wnam' });
        });

        it('should skip location hint for localhost', async () => {
            const request = new Request('http://localhost:8787/websocket?gameId=game1', {
                method: 'GET'
            });

            await worker.fetch(request, env, {} as ExecutionContext);

            // Should call get without locationHint in local dev
            expect(mockDurableObjectNamespace.get).toHaveBeenCalledWith(expect.anything());
            expect(mockDurableObjectNamespace.get).not.toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({ locationHint: expect.anything() })
            );
        });

        it('should use singleton WebSocket DO in local dev to avoid OOM', async () => {
            const request = new Request('http://localhost:8787/websocket?gameId=any-game-id', {
                method: 'GET'
            });

            await worker.fetch(request, env, {} as ExecutionContext);

            expect(mockDurableObjectNamespace.idFromName).toHaveBeenCalledWith('websocket');
        });
    });

    describe('Error handling', () => {
        it('should handle errors in Durable Object routing', async () => {
            const errorDurableObject = {
                fetch: vi.fn().mockRejectedValue(new Error('Durable Object error'))
            };
            mockDurableObjectNamespace.get.mockReturnValue(errorDurableObject);

            const request = new Request('https://example.com/websocket?gameId=game1', {
                method: 'GET'
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);
            const data = await response.json();

            expect(response.status).toBe(500);
            expect(data.error).toBe('Failed to route request to Durable Object');
            expect(data.details).toBe('Durable Object error');
        });

        it('should include CORS headers in error response', async () => {
            const errorDurableObject = {
                fetch: vi.fn().mockRejectedValue(new Error('Error'))
            };
            mockDurableObjectNamespace.get.mockReturnValue(errorDurableObject);

            const request = new Request('https://example.com/websocket?gameId=game1', {
                method: 'GET'
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);
            const headers = Object.fromEntries((response.headers as Headers).entries());

            expect(headers['access-control-allow-origin']).toBe('*');
        });
    });

    describe('404 handling', () => {
        it('should return 404 for unknown paths', async () => {
            const request = new Request('https://example.com/unknown', {
                method: 'GET'
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);
            const text = await response.text();

            expect(response.status).toBe(404);
            expect(text).toBe('Not found');
        });

        it('should include CORS headers in 404 response', async () => {
            const request = new Request('https://example.com/unknown', {
                method: 'GET'
            });

            const response = await worker.fetch(request, env, {} as ExecutionContext);
            const headers = Object.fromEntries((response.headers as Headers).entries());

            expect(headers['access-control-allow-origin']).toBe('*');
        });
    });
});
