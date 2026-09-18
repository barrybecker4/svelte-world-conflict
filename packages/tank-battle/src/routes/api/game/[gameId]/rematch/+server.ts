import type { RequestHandler } from './$types';
import { tankBattleRematchRoutes } from '$lib/server/rematchRoutes';

export const POST: RequestHandler = tankBattleRematchRoutes.rematch as unknown as RequestHandler;
