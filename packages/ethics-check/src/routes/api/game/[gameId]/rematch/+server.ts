import type { RequestHandler } from './$types';
import { ethicsCheckRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = ethicsCheckRematchRoutes.rematch as unknown as RequestHandler;
