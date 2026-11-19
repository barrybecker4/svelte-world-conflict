import type { RequestHandler } from './$types';
import { quantumRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = quantumRematchRoutes.arrive as unknown as RequestHandler;
