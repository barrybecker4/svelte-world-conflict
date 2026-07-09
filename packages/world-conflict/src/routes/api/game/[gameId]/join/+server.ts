import type { RequestHandler } from './$types';
import { handleWorldConflictJoin } from '$lib/server/routes/joinRouteHandler';

export const POST: RequestHandler = event => handleWorldConflictJoin(event);
