/**
 * Separate Worker for GameRoom Durable Object
 * This allows Durable Objects to work in local development
 */

import { GameRoom } from '../src/lib/server/game/room/GameRoom';

// Export the Durable Object class
export { GameRoom };

// Default export for the worker (required by Cloudflare)
export default {
    async fetch(request: Request, env: any, ctx: ExecutionContext): Promise<Response> {
        // This worker only hosts the Durable Object
        // Requests should be routed through the main Pages app
        return new Response('GameRoom Durable Object Worker', { status: 200 });
    }
};
