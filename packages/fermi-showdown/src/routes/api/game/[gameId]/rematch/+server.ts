import type { RequestHandler } from './$types';
import { fermiRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = fermiRematchRoutes.rematch as unknown as RequestHandler;
