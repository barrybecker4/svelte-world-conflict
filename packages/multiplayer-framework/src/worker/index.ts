import { type WebSocketServerEnv } from './WebSocketServer';
import { isLocalDevelopment } from '../shared';

/** Singleton name for the shared game-state DO (all game records keyed by gameId). */
const SHARED_STATE_DO_NAME = 'game-state';

/**
 * In local dev, use a single WebSocket DO for all games to avoid OOM.
 * Wrangler dev runs all DOs in one process and never evicts them; one DO per gameId would
 * accumulate indefinitely (e.g. overnight). Production uses one DO per gameId and CF evicts idle DOs.
 */
const SINGLETON_WEBSOCKET_DO_NAME = 'websocket';

/**
 * Worker environment with Durable Object bindings
 */
export interface WorkerEnv extends WebSocketServerEnv {
    WEBSOCKET_SERVER: DurableObjectNamespace;
    SHARED_GAME_STATE: DurableObjectNamespace;
}

/**
 * Common CORS headers for cross-origin requests
 */
const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
};

/**
 * WebSocket Worker for multiplayer games
 * This is the main entry point for the Cloudflare Worker
 */
export default {
    async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
        const url = new URL(request.url);

        // Handle CORS preflight requests
        if (request.method === 'OPTIONS') {
            return new Response(null, {
                status: 200,
                headers: CORS_HEADERS
            });
        }

        // Health check endpoint
        if (url.pathname === '/health') {
            return new Response('WebSocket worker is healthy', {
                status: 200,
                headers: {
                    'Content-Type': 'text/plain',
                    ...CORS_HEADERS
                }
            });
        }

        // Route game state to singleton DO (frees blob on DELETE; no accumulation of old games)
        if (url.pathname === '/state') {
            return handleSharedStateRequest(request, env);
        }

        // Route WebSocket and notification to per-game DO
        if (url.pathname === '/websocket' || url.pathname === '/notify') {
            return handleDurableObjectRequest(request, env);
        }

        return new Response('Not found', {
            status: 404,
            headers: CORS_HEADERS
        });
    }
};

/**
 * Route /state to the singleton SharedGameStateDO (storage keys record:${gameId}).
 */
async function handleSharedStateRequest(request: Request, env: WorkerEnv): Promise<Response> {
    try {
        const id = env.SHARED_GAME_STATE.idFromName(SHARED_STATE_DO_NAME);
        const durableObject = env.SHARED_GAME_STATE.get(id);
        return await durableObject.fetch(request);
    } catch (error) {
        console.error('[Worker] Error routing to SharedGameState DO:', error);
        return new Response(
            JSON.stringify({
                error: 'Failed to route state request to Durable Object',
                details: (error as Error).message
            }),
            {
                status: 500,
                headers: {
                    'Content-Type': 'application/json',
                    ...CORS_HEADERS
                }
            }
        );
    }
}

/**
 * Routes requests to the appropriate Durable Object instance (per-game WebSocketServer)
 */
async function handleDurableObjectRequest(request: Request, env: WorkerEnv): Promise<Response> {
    try {
        const gameId = await getGameIdFromRequest(request);
        if (!gameId) {
            return new Response(JSON.stringify({ error: 'Missing gameId query parameter or request body field' }), {
                status: 400,
                headers: {
                    'Content-Type': 'application/json',
                    ...CORS_HEADERS
                }
            });
        }
        const url = new URL(request.url);

        // Use location hint to ensure consistent global routing
        // All game instances route to Western North America for accessibility from any region
        // NOTE: Location hint is disabled in local dev (localhost) to avoid routing issues with wrangler dev
        const locationHint = 'wnam'; // Western North America (California, Oregon)

        // Detect local dev using shared utility function
        // This is more reliable than env variables which may not be set correctly
        const isLocalDev = isLocalDevelopment(url);

        const proc = (globalThis as Record<string, unknown>).process as
            | { env?: Record<string, string | undefined> }
            | undefined;
        const verbose =
            typeof proc !== 'undefined' &&
            proc != null &&
            typeof proc.env !== 'undefined' &&
            proc.env?.DEBUG_WEBSOCKET === '1';
        if (verbose && url.pathname === '/websocket') {
            console.log(`[Worker] ${request.method} ${url.pathname} game=${gameId.substring(0, 12)}`);
        }

        const doName = isLocalDev ? SINGLETON_WEBSOCKET_DO_NAME : gameId;
        const id = env.WEBSOCKET_SERVER.idFromName(doName);

        // Only use locationHint in production to ensure cross-region routing
        // In local dev, skip locationHint as wrangler dev doesn't support it properly
        const durableObject = isLocalDev
            ? env.WEBSOCKET_SERVER.get(id)
            : env.WEBSOCKET_SERVER.get(id, { locationHint });

        // Reduced logging

        return await durableObject.fetch(request);
    } catch (error) {
        console.error('[Worker] Error routing to Durable Object:', error);
        return new Response(
            JSON.stringify({
                error: 'Failed to route request to Durable Object',
                details: (error as Error).message
            }),
            {
                status: 500,
                headers: {
                    'Content-Type': 'application/json',
                    ...CORS_HEADERS
                }
            }
        );
    }
}

/**
 * Body shape for notification requests
 */
interface NotificationBody {
    gameId?: string;
}

/**
 * Extract gameId from request (query param or body). Returns null if missing.
 */
async function getGameIdFromRequest(request: Request): Promise<string | null> {
    const url = new URL(request.url);
    let gameId = url.searchParams.get('gameId');

    // For POST requests (notifications), get gameId from body when not gzip (body is opaque bytes)
    if (!gameId && request.method === 'POST' && url.pathname === '/notify') {
        const encoding = request.headers.get('Content-Encoding');
        if (encoding !== 'gzip' && encoding !== 'br') {
            try {
                const clonedRequest = request.clone();
                const text = await clonedRequest.text();
                if (text.length > 0) {
                    const body = JSON.parse(text) as NotificationBody;
                    gameId = body.gameId ?? null;
                }
            } catch {
                // Invalid JSON or empty body
            }
        }
    }

    return gameId;
}

// Export Durable Object classes only (wrangler entry — non-handler exports break the worker).
// Tick Room Host for game packages: import from 'multiplayer-framework/worker/tickRoomHost'.
export { WebSocketServer, type WebSocketServerEnv } from './WebSocketServer';
export { SharedGameStateDO } from './SharedGameStateDO';
export { SessionManager, type SessionInfo, type SessionRemovalResult } from './SessionManager';
