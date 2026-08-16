import { describe, expect, it, vi } from 'vitest';
import { createE2eCleanupHandler } from './e2eCleanup';

function platformWithSecret(secret?: string) {
    return { env: secret ? { E2E_CLEANUP_SECRET: secret } : {} };
}

describe('createE2eCleanupHandler', () => {
    it('returns 404 when cleanup secret is not configured', async () => {
        const handler = createE2eCleanupHandler({
            createStorage: () => ({ deleteGame: vi.fn() })
        });

        const response = await handler({
            request: new Request('http://localhost/api/e2e/cleanup', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameIds: ['g1'] })
            }),
            platform: platformWithSecret()
        });

        expect(response.status).toBe(404);
    });

    it('returns 401 when secret header does not match', async () => {
        const handler = createE2eCleanupHandler({
            createStorage: () => ({ deleteGame: vi.fn() })
        });

        const response = await handler({
            request: new Request('http://localhost/api/e2e/cleanup', {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'x-e2e-cleanup-secret': 'wrong'
                },
                body: JSON.stringify({ gameIds: ['g1'] })
            }),
            platform: platformWithSecret('expected')
        });

        expect(response.status).toBe(401);
    });

    it('deletes listed game ids when authorized', async () => {
        const deleteGame = vi.fn(async () => undefined);
        const handler = createE2eCleanupHandler({
            createStorage: () => ({ deleteGame })
        });

        const response = await handler({
            request: new Request('http://localhost/api/e2e/cleanup', {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'x-e2e-cleanup-secret': 'expected'
                },
                body: JSON.stringify({ gameIds: ['g1', 'g2'] })
            }),
            platform: platformWithSecret('expected')
        });

        const body = await response.json();
        expect(response.status).toBe(200);
        expect(body.deleted).toEqual(['g1', 'g2']);
        expect(body.errors).toEqual([]);
        expect(deleteGame).toHaveBeenCalledWith('g1');
        expect(deleteGame).toHaveBeenCalledWith('g2');
    });

    it('collects per-game errors without failing the whole request', async () => {
        const deleteGame = vi.fn(async (gameId: string) => {
            if (gameId === 'bad') throw new Error('boom');
        });
        const handler = createE2eCleanupHandler({
            createStorage: () => ({ deleteGame })
        });

        const response = await handler({
            request: new Request('http://localhost/api/e2e/cleanup', {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'x-e2e-cleanup-secret': 'expected'
                },
                body: JSON.stringify({ gameIds: ['ok', 'bad'] })
            }),
            platform: platformWithSecret('expected')
        });

        const body = await response.json();
        expect(response.status).toBe(200);
        expect(body.deleted).toEqual(['ok']);
        expect(body.errors).toEqual([{ gameId: 'bad', error: 'boom' }]);
    });
});
