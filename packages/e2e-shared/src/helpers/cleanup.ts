import type { APIRequestContext } from '@playwright/test';

const trackedGameIds = new Set<string>();

export function trackCreatedGame(gameId: string): void {
    if (gameId) {
        trackedGameIds.add(gameId);
    }
}

export function drainTrackedGames(): string[] {
    const ids = [...trackedGameIds];
    trackedGameIds.clear();
    return ids;
}

export function peekTrackedGames(): string[] {
    return [...trackedGameIds];
}

export type CleanupGamesResult = {
    deleted: string[];
    errors: { gameId: string; error: string }[];
    skipped: boolean;
    reason?: string;
};

/**
 * Best-effort DELETE /api/e2e/cleanup for games created during e2e.
 * Skips when E2E_CLEANUP_SECRET is unset (route is disabled on the server too).
 */
export async function cleanupGamesViaApi(
    request: APIRequestContext,
    gameIds: string[],
    options?: { baseURL?: string }
): Promise<CleanupGamesResult> {
    if (gameIds.length === 0) {
        return { deleted: [], errors: [], skipped: true, reason: 'no-game-ids' };
    }

    const secret = process.env.E2E_CLEANUP_SECRET;
    if (!secret) {
        console.warn(
            `[e2e-cleanup] Skipping cleanup of ${gameIds.length} game(s); set E2E_CLEANUP_SECRET to enable.`
        );
        return { deleted: [], errors: [], skipped: true, reason: 'missing-secret' };
    }

    const url = options?.baseURL
        ? new URL('/api/e2e/cleanup', options.baseURL).toString()
        : '/api/e2e/cleanup';

    try {
        const response = await request.delete(url, {
            data: { gameIds },
            headers: {
                'Content-Type': 'application/json',
                'x-e2e-cleanup-secret': secret
            },
            timeout: 30000
        });

        if (response.status() === 404) {
            console.warn(
                '[e2e-cleanup] Cleanup route returned 404 (E2E_CLEANUP_SECRET unset on server). Games left in storage.'
            );
            return { deleted: [], errors: [], skipped: true, reason: 'server-disabled' };
        }

        if (!response.ok()) {
            const text = await response.text().catch(() => '');
            console.warn(`[e2e-cleanup] Cleanup failed (${response.status()}): ${text}`);
            return {
                deleted: [],
                errors: gameIds.map(gameId => ({ gameId, error: `HTTP ${response.status()}` })),
                skipped: false
            };
        }

        const body = (await response.json()) as {
            deleted?: string[];
            errors?: { gameId: string; error: string }[];
        };

        return {
            deleted: body.deleted ?? [],
            errors: body.errors ?? [],
            skipped: false
        };
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`[e2e-cleanup] Cleanup request failed: ${message}`);
        return {
            deleted: [],
            errors: gameIds.map(gameId => ({ gameId, error: message })),
            skipped: false
        };
    }
}
