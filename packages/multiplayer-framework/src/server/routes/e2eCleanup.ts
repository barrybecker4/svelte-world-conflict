import { logger } from '../../shared/platform/logger';
import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';

export type E2eCleanupStorage = {
    deleteGame(gameId: string): Promise<void>;
};

export type CreateE2eCleanupHandlerOptions<TPlatform> = {
    createStorage: (platform: TPlatform) => E2eCleanupStorage;
    /** Override secret lookup; default reads `platform.env.E2E_CLEANUP_SECRET`. */
    getCleanupSecret?: (platform: TPlatform) => string | undefined;
};

type E2eCleanupRequest = {
    request: Request;
    platform: unknown;
};

function defaultGetCleanupSecret(platform: unknown): string | undefined {
    const env = (platform as { env?: Record<string, unknown> } | null)?.env;
    const secret = env?.E2E_CLEANUP_SECRET;
    return typeof secret === 'string' && secret.length > 0 ? secret : undefined;
}

/**
 * DELETE /api/e2e/cleanup — delete games created by production/local e2e runs.
 * Disabled (404) when `E2E_CLEANUP_SECRET` is unset. Requires matching
 * `x-e2e-cleanup-secret` header.
 */
export function createE2eCleanupHandler<TPlatform>(options: CreateE2eCleanupHandlerOptions<TPlatform>) {
    return async ({ request, platform }: E2eCleanupRequest): Promise<Response> => {
        try {
            const validPlatform = requirePlatform(platform as TPlatform | undefined);
            const configured =
                options.getCleanupSecret?.(validPlatform) ?? defaultGetCleanupSecret(validPlatform);

            if (!configured) {
                return jsonResponse({ error: 'Not found' }, 404);
            }

            const provided = request.headers.get('x-e2e-cleanup-secret');
            if (!provided || provided !== configured) {
                return jsonResponse({ error: 'Unauthorized' }, 401);
            }

            let body: unknown;
            try {
                body = await request.json();
            } catch {
                return jsonResponse({ error: 'Invalid JSON body' }, 400);
            }

            const gameIds = (body as { gameIds?: unknown })?.gameIds;
            if (!Array.isArray(gameIds) || gameIds.length === 0 || !gameIds.every(id => typeof id === 'string')) {
                return jsonResponse({ error: 'gameIds must be a non-empty string array' }, 400);
            }

            const storage = options.createStorage(validPlatform);
            const deleted: string[] = [];
            const errors: { gameId: string; error: string }[] = [];

            for (const gameId of gameIds as string[]) {
                try {
                    await storage.deleteGame(gameId);
                    deleted.push(gameId);
                } catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    logger.warn(`[e2e/cleanup] failed to delete ${gameId}:`, error);
                    errors.push({ gameId, error: message });
                }
            }

            return jsonResponse({ deleted, errors });
        } catch (error) {
            logger.error('[e2e/cleanup] handler error:', error);
            return jsonResponse({ error: 'Failed to cleanup games' }, 500);
        }
    };
}
