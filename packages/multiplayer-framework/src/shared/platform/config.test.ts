import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    buildWebSocketUrl,
    getWorkerHttpUrl,
    isLocalDevelopment,
    shouldUseLocalWebSocketWorker,
    type WebSocketConfig
} from './config';

const prodConfig: WebSocketConfig = {
    workerUrl: 'https://worker.example.workers.dev',
    localHost: 'localhost:8787'
};

// ─── isLocalDevelopment ───────────────────────────────────────────────────────

describe('isLocalDevelopment', () => {
    describe('URL object', () => {
        it('returns true for localhost hostname', () => {
            expect(isLocalDevelopment(new URL('http://localhost:5173'))).toBe(true);
        });

        it('returns true for 127.0.0.1 hostname', () => {
            expect(isLocalDevelopment(new URL('http://127.0.0.1:5173'))).toBe(true);
        });

        it('returns true for port 8787 (wrangler dev)', () => {
            expect(isLocalDevelopment(new URL('http://worker.example.dev:8787'))).toBe(true);
        });

        it('returns false for a production hostname', () => {
            expect(isLocalDevelopment(new URL('https://my-game.pages.dev'))).toBe(false);
        });
    });

    describe('string hostname', () => {
        it('returns true for "localhost"', () => {
            expect(isLocalDevelopment('localhost')).toBe(true);
        });

        it('returns true for "127.0.0.1"', () => {
            expect(isLocalDevelopment('127.0.0.1')).toBe(true);
        });

        it('returns false for a production hostname string', () => {
            expect(isLocalDevelopment('my-game.workers.dev')).toBe(false);
        });
    });

    describe('browser context (window.location)', () => {
        afterEach(() => {
            vi.unstubAllGlobals();
        });

        it('returns true when hostname is localhost', () => {
            vi.stubGlobal('window', { location: { hostname: 'localhost', port: '5173' } });
            expect(isLocalDevelopment()).toBe(true);
        });

        it('returns true when hostname is 127.0.0.1', () => {
            vi.stubGlobal('window', { location: { hostname: '127.0.0.1', port: '' } });
            expect(isLocalDevelopment()).toBe(true);
        });

        it('returns true when port is 8787', () => {
            vi.stubGlobal('window', { location: { hostname: 'worker.example', port: '8787' } });
            expect(isLocalDevelopment()).toBe(true);
        });

        it('returns false for a production domain', () => {
            vi.stubGlobal('window', { location: { hostname: 'my-game.pages.dev', port: '' } });
            expect(isLocalDevelopment()).toBe(false);
        });
    });

    describe('server-side context (no window)', () => {
        // Node test environment has no window by default
        type NodeEnvLike = { env?: { NODE_ENV?: string } };
        const proc = () => (globalThis as { process?: NodeEnvLike }).process!;

        function withNodeEnv(value: string | undefined, fn: () => void): void {
            const original = proc().env?.NODE_ENV;
            if (proc().env) proc().env!.NODE_ENV = value;
            try {
                fn();
            } finally {
                if (proc().env) proc().env!.NODE_ENV = original;
            }
        }

        it('returns true when NODE_ENV is "development"', () => {
            withNodeEnv('development', () => expect(isLocalDevelopment()).toBe(true));
        });

        it('returns false when NODE_ENV is "production"', () => {
            withNodeEnv('production', () => expect(isLocalDevelopment()).toBe(false));
        });

        it('returns false when NODE_ENV is "test"', () => {
            withNodeEnv('test', () => expect(isLocalDevelopment()).toBe(false));
        });

        it('returns false when process is not available', () => {
            const originalProc = (globalThis as Record<string, unknown>).process;
            (globalThis as Record<string, unknown>).process = undefined;
            try {
                expect(isLocalDevelopment()).toBe(false);
            } finally {
                (globalThis as Record<string, unknown>).process = originalProc;
            }
        });
    });
});

// ─── shouldUseLocalWebSocketWorker ────────────────────────────────────────────

describe('shouldUseLocalWebSocketWorker', () => {
    it('returns false when localHost is missing', () => {
        expect(shouldUseLocalWebSocketWorker({ workerUrl: 'https://worker.example.workers.dev' })).toBe(false);
    });

    it('returns true under Vite DEV even when NODE_ENV is not development', () => {
        // Vitest sets import.meta.env.DEV; this models wrangler pages API routes.
        type NodeEnvLike = { env?: { NODE_ENV?: string } };
        const proc = (globalThis as { process?: NodeEnvLike }).process!;
        const original = proc.env?.NODE_ENV;
        if (proc.env) proc.env.NODE_ENV = 'production';
        try {
            expect(shouldUseLocalWebSocketWorker(prodConfig)).toBe(true);
        } finally {
            if (proc.env) proc.env.NODE_ENV = original;
        }
    });
});

// ─── getWorkerHttpUrl ─────────────────────────────────────────────────────────

describe('getWorkerHttpUrl', () => {
    it('returns http://localHost when isLocal is true', () => {
        expect(getWorkerHttpUrl(prodConfig, true)).toBe('http://localhost:8787');
    });

    it('defaults to http://localhost:8787 when isLocal and no localHost configured', () => {
        expect(getWorkerHttpUrl({ workerUrl: 'https://worker.example.workers.dev' }, true)).toBe(
            'http://localhost:8787'
        );
    });

    it('returns workerUrl unchanged when it starts with https://', () => {
        expect(getWorkerHttpUrl(prodConfig, false)).toBe('https://worker.example.workers.dev');
    });

    it('returns workerUrl unchanged when it starts with http://', () => {
        const cfg = { ...prodConfig, workerUrl: 'http://worker.example.workers.dev' };
        expect(getWorkerHttpUrl(cfg, false)).toBe('http://worker.example.workers.dev');
    });

    it('prepends https:// to a protocol-less workerUrl', () => {
        const cfg = { ...prodConfig, workerUrl: 'worker.example.workers.dev' };
        expect(getWorkerHttpUrl(cfg, false)).toBe('https://worker.example.workers.dev');
    });

    it('defaults isLocal to false', () => {
        expect(getWorkerHttpUrl(prodConfig)).toBe('https://worker.example.workers.dev');
    });
});

// ─── buildWebSocketUrl ────────────────────────────────────────────────────────

describe('buildWebSocketUrl', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('returns empty string when window is undefined (server context)', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(buildWebSocketUrl('game-1', prodConfig)).toBe('');
    });

    describe('in a browser context', () => {
        beforeEach(() => {
            vi.spyOn(console, 'log').mockImplementation(() => {});
            vi.spyOn(console, 'error').mockImplementation(() => {});
        });

        describe('local dev (localhost)', () => {
            beforeEach(() => {
                vi.stubGlobal('window', { location: { hostname: 'localhost', port: '5173' } });
            });

            it('throws on empty gameId', () => {
                expect(() => buildWebSocketUrl('', prodConfig)).toThrow('Invalid gameId');
            });

            it('throws on gameId "null"', () => {
                expect(() => buildWebSocketUrl('null', prodConfig)).toThrow('Invalid gameId');
            });

            it('throws on gameId "undefined"', () => {
                expect(() => buildWebSocketUrl('undefined', prodConfig)).toThrow('Invalid gameId');
            });

            it('returns ws:// URL pointing at localHost', () => {
                expect(buildWebSocketUrl('game-1', prodConfig)).toBe('ws://localhost:8787/websocket?gameId=game-1');
            });

            it('falls back to wss:// production URL when localHost is not configured', () => {
                expect(buildWebSocketUrl('game-1', { workerUrl: 'https://worker.example.workers.dev' })).toBe(
                    'wss://worker.example.workers.dev/websocket?gameId=game-1'
                );
            });

            it('throws when not local and workerUrl is empty', () => {
                vi.stubGlobal('window', { location: { hostname: 'my-game.pages.dev', port: '' } });
                expect(() => buildWebSocketUrl('game-1', { workerUrl: '' })).toThrow('workerUrl is not defined');
            });

            it('URL-encodes special characters in gameId', () => {
                expect(buildWebSocketUrl('game a/b', prodConfig)).toContain('gameId=game%20a%2Fb');
            });
        });

        describe('production browser', () => {
            beforeEach(() => {
                vi.stubGlobal('window', { location: { hostname: 'my-game.pages.dev', port: '' } });
            });

            it('returns wss:// for an https:// workerUrl', () => {
                expect(buildWebSocketUrl('game-1', prodConfig)).toBe(
                    'wss://worker.example.workers.dev/websocket?gameId=game-1'
                );
            });

            it('returns ws:// for an http:// workerUrl', () => {
                expect(buildWebSocketUrl('game-1', { workerUrl: 'http://worker.example' })).toBe(
                    'ws://worker.example/websocket?gameId=game-1'
                );
            });

            it('returns wss:// for a protocol-less workerUrl', () => {
                expect(buildWebSocketUrl('game-1', { workerUrl: 'worker.example.workers.dev' })).toBe(
                    'wss://worker.example.workers.dev/websocket?gameId=game-1'
                );
            });
        });
    });
});
