import { normalizeGameRecord } from '@dnd/game-core/game/normalizeGameRecord';
import type { GameRecord } from '@dnd/game-core/types';
import type { DndWorkerEnv } from '../env';
import { dndWarn } from '../dndLog';

/**
 * Pull a game snapshot from the Pages app's public game endpoint.
 *
 * Uses `/api/game/{gameId}` (which returns `{ game }`) rather than the internal
 * service-auth route so this works even before a fresh SvelteKit route table
 * has been picked up by the dev server.
 */
export async function pullGameFromPagesApp(
    env: DndWorkerEnv,
    gameId: string
): Promise<GameRecord | null> {
    const base = env.PAGES_APP_URL?.trim();
    if (!base) return null;
    const headers: Record<string, string> = { Accept: 'application/json' };
    const secret = (env as unknown as Record<string, string>).SERVICE_AUTH_SECRET;
    if (secret) headers['X-Service-Auth'] = secret;
    const baseUrl = base.replace(/\/$/, '');
    const candidates = [
        `${baseUrl}/api/internal/game/${encodeURIComponent(gameId)}`,
        `${baseUrl}/api/game/${encodeURIComponent(gameId)}`
    ];
    let lastStatus: number | undefined;
    for (const url of candidates) {
        try {
            const res = await fetch(url, { headers });
            if (res.ok) {
                const data = (await res.json()) as {
                    gameRecord?: GameRecord;
                    game?: GameRecord;
                };
                const raw = data.gameRecord ?? data.game ?? null;
                return raw ? normalizeGameRecord(raw) : null;
            }
            lastStatus = res.status;
        } catch (e) {
            dndWarn(gameId, 'pages_pull_unreachable', {
                url,
                error: e instanceof Error ? e.message : String(e)
            });
        }
    }
    if (lastStatus !== undefined) {
        dndWarn(gameId, 'pages_pull_failed', { status: lastStatus });
    }
    return null;
}
