import type { RequestHandler } from './$types';
import { namedSeatRoutes } from '$lib/server/namedSeatRoutes';

export const POST: RequestHandler = namedSeatRoutes.playerEvent!;
