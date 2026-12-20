import type { RequestHandler } from './$types';
import { capablancaRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = capablancaRematchRoutes.rematch as unknown as RequestHandler;
