import type { RequestHandler } from './$types';
import { qDayRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = async (event) => qDayRematchRoutes.rematch(event);

export const PUT: RequestHandler = async (event) => qDayRematchRoutes.arrive(event);
