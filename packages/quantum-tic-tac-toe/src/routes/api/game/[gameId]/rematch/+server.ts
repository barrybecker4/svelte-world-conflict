import type { RequestHandler } from './$types';
import { quantumRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = quantumRematchRoutes.rematch as unknown as RequestHandler;
