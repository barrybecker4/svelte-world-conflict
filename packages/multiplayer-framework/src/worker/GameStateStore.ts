import { getCorsHeaders, createErrorResponse } from './http-utils';
import type { RoomCodeStore } from './RoomCodeStore';

/**
 * Request body for PUT operations
 */
interface PutRequestBody {
    gameRecord?: any;
    expectedLastUpdateAt?: number;
}

/** Storage keys for one request's game. */
interface StateKeys {
    gameId: string;
    storageKey: string;
    metaKey: string;
}

export interface GameStateMeta {
    lastUpdateAt: number;
    roomClosed?: boolean;
    /** Set while a delayed delete is pending; any later write drops it. */
    expiresAt?: number;
}

/** Lightweight metadata avoids loading the full record for version and room checks. */
const META_KEY_SUFFIX = '_meta';

/**
 * Strongly-consistent storage for a game's GameRecord (or any authoritative game state blob).
 *
 * Why this exists:
 * - Cloudflare KV is eventually consistent, which can cause stale reads to overwrite fresh writes.
 * - Durable Object storage is strongly consistent for a given gameId (DO instance).
 *
 * Endpoints:
 * - GET /state?gameId=...       -> returns { gameRecord }
 * - GET /state?gameId=...&meta=1 -> returns { lastUpdateAt } only (avoids loading full record; for memory)
 * - PUT /state?gameId=...      -> body: { gameRecord, expectedLastUpdateAt? }
 * - DELETE /state?gameId=...   -> deletes stored record
 * - DELETE /state?gameId=...&delayMs=N -> keeps it readable for N ms, then deletes it (DO alarm)
 *
 * When used from SharedGameStateDO, storage keys are record:${gameId} and record:${gameId}_meta
 * so deleting a game frees that key's blob (no accumulation of old game state).
 */
/** Log at most every N full GET/PUT to reduce heap churn on long-lived DO (e.g. tab open overnight) */
const STATE_LOG_EVERY_N = 60;

/** Storage key prefix for shared game-state DO (one DO, many keys). */
export const RECORD_KEY_PREFIX = 'record:';
const EXPIRY_KEY_PREFIX = 'expiry:';

export function gameStateKeys(gameId: string): StateKeys {
    const storageKey = `${RECORD_KEY_PREFIX}${gameId}`;
    return { gameId, storageKey, metaKey: storageKey + META_KEY_SUFFIX };
}

/**
 * Attempt to log worker heap usage. Works in wrangler local dev (Node.js process);
 * silently no-ops in production Cloudflare Workers (no process global).
 */
function logWorkerHeapIfAvailable(context: string): void {
    try {
        const proc = (
            globalThis as unknown as {
                process?: { memoryUsage?: () => { heapUsed: number; heapTotal: number; rss: number } };
            }
        ).process;
        if (proc?.memoryUsage) {
            const mu = proc.memoryUsage();
            const heapMb = (mu.heapUsed / 1024 / 1024).toFixed(0);
            const totalMb = (mu.heapTotal / 1024 / 1024).toFixed(0);
            const rssMb = (mu.rss / 1024 / 1024).toFixed(0);
            const pct = ((mu.heapUsed / mu.heapTotal) * 100).toFixed(0);
            console.log(`[DO] Worker heap ${context}: ${heapMb}/${totalMb}MB (${pct}%) rss=${rssMb}MB`);
        }
    } catch {
        // Not available in production runtime
    }
}

export class GameStateStore {
    private readonly corsHeaders: Record<string, string>;
    private requestCount = 0;

    constructor(
        private storage: DurableObjectStorage,
        private readonly roomCodes?: RoomCodeStore
    ) {
        this.corsHeaders = getCorsHeaders('GET, PUT, DELETE, OPTIONS');
    }

    /**
     * Handle HTTP request for game state operations.
     * Storage keys are derived from URL ?gameId=... (record:${gameId}, record:${gameId}_meta).
     */
    async handleRequest(request: Request): Promise<Response> {
        const url = new URL(request.url);
        const gameId = url.searchParams.get('gameId');
        if (!gameId) {
            return new Response(JSON.stringify({ error: 'Missing gameId' }), {
                status: 400,
                headers: this.corsHeaders
            });
        }
        // Keys are per request, never instance state: one SharedGameStateDO serves every game, and
        // requests interleave at awaits (e.g. reading the body), so a shared field could be
        // overwritten by another game's request and this request would read/write the wrong record.
        const keys = gameStateKeys(gameId);

        // Preflight handled in worker, but safe to keep here too
        if (request.method === 'OPTIONS') {
            return this.handleOptions();
        }

        try {
            if (request.method === 'GET') {
                return await this.handleGet(request, keys);
            }

            if (request.method === 'DELETE') {
                return await this.handleDelete(keys, Number(url.searchParams.get('delayMs')));
            }

            if (request.method === 'PUT') {
                const body = (await request.json()) as PutRequestBody;
                return await this.handlePut(body, keys);
            }

            return new Response(JSON.stringify({ error: 'Method not allowed' }), {
                status: 405,
                headers: this.corsHeaders
            });
        } catch (error) {
            console.error('[DO] /state error:', error instanceof Error ? error.message : String(error));
            return createErrorResponse(error as Error, 500, this.corsHeaders);
        }
    }

    /**
     * Handle GET request - retrieve game record or metadata only (meta=1 avoids loading full blob)
     */
    private async handleGet(request: Request, { storageKey, metaKey }: StateKeys): Promise<Response> {
        const url = new URL(request.url);
        const metaOnly = url.searchParams.get('meta') === '1';

        if (metaOnly) {
            let meta = await this.storage.get<{ lastUpdateAt: number }>(metaKey);
            if (!meta?.lastUpdateAt) {
                const gameRecord = await this.storage.get<any>(storageKey);
                if (!gameRecord?.lastUpdateAt) {
                    return new Response(JSON.stringify({ error: 'Game record not found' }), {
                        status: 404,
                        headers: this.corsHeaders
                    });
                }
                meta = { lastUpdateAt: gameRecord.lastUpdateAt };
                await this.storage.put(metaKey, meta);
            }
            return new Response(JSON.stringify({ lastUpdateAt: meta!.lastUpdateAt }), {
                status: 200,
                headers: this.corsHeaders
            });
        }

        const gameRecord = await this.storage.get<unknown>(storageKey);
        if (!gameRecord) {
            return new Response(JSON.stringify({ error: 'Game record not found' }), {
                status: 404,
                headers: this.corsHeaders
            });
        }

        const body = JSON.stringify({ gameRecord });
        const sizeKB = Math.round(body.length / 1024);
        this.requestCount++;
        if (this.requestCount % STATE_LOG_EVERY_N === 0) {
            console.log(`[DO] /state GET full size=${sizeKB}KB (logged every ${STATE_LOG_EVERY_N})`);
            logWorkerHeapIfAvailable(`after GET #${this.requestCount}`);
        }

        return new Response(body, {
            status: 200,
            headers: this.corsHeaders
        });
    }

    /**
     * Handle PUT request - store or update game record with optimistic locking
     */
    private async handlePut(body: PutRequestBody, { gameId, storageKey, metaKey }: StateKeys): Promise<Response> {
        if (!body?.gameRecord || typeof body.gameRecord !== 'object') {
            return new Response(JSON.stringify({ error: 'Missing gameRecord' }), {
                status: 400,
                headers: this.corsHeaders
            });
        }

        // Use meta-only read for optimistic locking to avoid loading the full game record into
        // V8 heap on every PUT (which happens every tick).
        const existingMeta = await this.storage.get<GameStateMeta>(metaKey);
        const expected = body.expectedLastUpdateAt;

        if (expected !== undefined && existingMeta?.lastUpdateAt !== undefined) {
            // Same optimistic-lock semantics as the app uses: reject if stored version is newer.
            if (existingMeta.lastUpdateAt > expected) {
                return new Response(
                    JSON.stringify({
                        error: 'Version conflict',
                        expectedLastUpdateAt: expected,
                        actualLastUpdateAt: existingMeta.lastUpdateAt
                    }),
                    {
                        status: 409,
                        headers: this.corsHeaders
                    }
                );
            }
        }

        // lastUpdateAt handling:
        // - If no meta exists this is the first write; preserve an existing lastUpdateAt (migration from KV)
        // - If the record already exists, bump lastUpdateAt to "now" for monotonic updates
        const now = Date.now();
        const isFirstWrite = !existingMeta;
        const preserved = typeof body.gameRecord.lastUpdateAt === 'number' ? body.gameRecord.lastUpdateAt : undefined;
        const lastUpdateAt = isFirstWrite && preserved ? preserved : now;
        body.gameRecord.lastUpdateAt = lastUpdateAt;

        const meta: GameStateMeta = { lastUpdateAt };
        // Submit cleanup and both writes without an intervening await so the DO commits them together.
        if (body.gameRecord.status === 'ACTIVE' || body.gameRecord.status === 'COMPLETED') {
            meta.roomClosed = true;
            if (!existingMeta?.roomClosed) this.roomCodes?.releaseForState(gameId);
        }
        const writes: Promise<unknown>[] = [
            this.storage.put(storageKey, body.gameRecord),
            this.storage.put(metaKey, meta)
        ];
        if (existingMeta?.expiresAt) writes.push(this.storage.delete(EXPIRY_KEY_PREFIX + gameId));
        await Promise.all(writes);
        this.requestCount++;
        const shouldLog = this.requestCount % STATE_LOG_EVERY_N === 0;
        const sizeKB = shouldLog ? Math.round(JSON.stringify(body.gameRecord).length / 1024) : 0;
        // Drop reference to large object so it can be GC'd before request completes
        (body as { gameRecord?: unknown }).gameRecord = undefined;
        if (shouldLog) {
            console.log(
                `[DO] /state PUT size=${sizeKB}KB lastUpdateAt=${lastUpdateAt} (logged every ${STATE_LOG_EVERY_N})`
            );
            logWorkerHeapIfAvailable(`after PUT #${this.requestCount}`);
        }

        return new Response(JSON.stringify({ success: true, lastUpdateAt }), {
            status: 200,
            headers: this.corsHeaders
        });
    }

    /**
     * Handle DELETE request - remove game record, now or after `delayMs`
     */
    private async handleDelete(keys: StateKeys, delayMs: number): Promise<Response> {
        this.roomCodes?.releaseForState(keys.gameId);
        const meta = delayMs > 0 ? await this.storage.get<GameStateMeta>(keys.metaKey) : undefined;
        if (meta) {
            await this.scheduleDelete(keys, meta, Date.now() + delayMs);
        } else {
            await this.deleteRecord(keys);
        }
        return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: this.corsHeaders
        });
    }

    private async scheduleDelete({ gameId, metaKey }: StateKeys, meta: GameStateMeta, expiresAt: number) {
        await Promise.all([
            this.storage.put(metaKey, { ...meta, expiresAt }),
            this.storage.put(EXPIRY_KEY_PREFIX + gameId, expiresAt)
        ]);
        const alarm = await this.storage.getAlarm();
        if (alarm === null || alarm > expiresAt) await this.storage.setAlarm(expiresAt);
    }

    private async deleteRecord({ gameId, storageKey, metaKey }: StateKeys): Promise<void> {
        await Promise.all([
            this.storage.delete(storageKey),
            this.storage.delete(metaKey),
            this.storage.delete(EXPIRY_KEY_PREFIX + gameId)
        ]);
    }

    /** Delete records whose delay has passed and re-arm the alarm for the rest. */
    async purgeExpired(now = Date.now()): Promise<void> {
        const pending = await this.storage.list<number>({ prefix: EXPIRY_KEY_PREFIX });
        let next: number | null = null;
        for (const [key, expiresAt] of pending) {
            if (expiresAt <= now) {
                await this.deleteRecord(gameStateKeys(key.slice(EXPIRY_KEY_PREFIX.length)));
            } else if (next === null || expiresAt < next) {
                next = expiresAt;
            }
        }
        if (next !== null) await this.storage.setAlarm(next);
    }

    /**
     * Handle OPTIONS request - CORS preflight
     */
    private handleOptions(): Response {
        return new Response(null, { status: 200, headers: this.corsHeaders });
    }
}
