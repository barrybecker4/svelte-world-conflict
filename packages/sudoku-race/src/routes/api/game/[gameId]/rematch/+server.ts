import type { RequestHandler } from './$types';
import { sudokuRematchRoutes } from '$lib/server/rematchRoutes';

export const POST: RequestHandler = sudokuRematchRoutes.rematch as unknown as RequestHandler;
