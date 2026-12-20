import type { RequestHandler } from './$types';
import { galactopolyRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = galactopolyRematchRoutes.rematch as unknown as RequestHandler;
