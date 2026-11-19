import type { RequestHandler } from './$types';
import { namedSeatRoutes } from '#lib/server/namedSeatRoutes.js';

export const POST: RequestHandler = namedSeatRoutes.playerEvent!;
