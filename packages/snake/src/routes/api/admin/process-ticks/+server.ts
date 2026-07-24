import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** KV tick simulation removed — ACTIVE games require SnakeRoom DO. */
export const POST: RequestHandler = async () => {
    return json(
        {
            error: 'process-ticks disabled',
            message: 'Snake simulation runs in SnakeRoom only. Start npm run dev -w snake.'
        },
        { status: 410 }
    );
};
