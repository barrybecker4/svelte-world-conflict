import type { RequestHandler } from './$types';
import { sudokuRematchRoutes } from '#lib/server/rematchRoutes.js';

export const POST: RequestHandler = sudokuRematchRoutes.arrive as unknown as RequestHandler;
