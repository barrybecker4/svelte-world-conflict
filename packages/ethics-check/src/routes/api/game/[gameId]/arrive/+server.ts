import type { RequestHandler } from './$types';
import { ethicsCheckRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = ethicsCheckRematchRoutes.arrive as unknown as RequestHandler;
