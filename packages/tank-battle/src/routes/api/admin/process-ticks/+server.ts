import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** KV tick simulation removed — ACTIVE games require TankBattleRoom DO. */
export const POST: RequestHandler = async () => {
    return json(
        {
            error: 'process-ticks disabled',
            message: 'Tank battle simulation runs in TankBattleRoom only. Start npm run dev -w tank-battle.'
        },
        { status: 410 }
    );
};
