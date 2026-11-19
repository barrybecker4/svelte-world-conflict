import type { RequestHandler } from './$types';
import { tankBattleRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = tankBattleRematchRoutes.arrive as unknown as RequestHandler;
