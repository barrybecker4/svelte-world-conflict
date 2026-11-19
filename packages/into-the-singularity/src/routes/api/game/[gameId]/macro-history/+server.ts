import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { formatMacroHistoryResponse } from '#lib/server/routes/macroHistoryHelpers.js';
import { resolveMacroHistoryData } from '#lib/server/routes/macroHistoryResolver.js';
import { handleGameIdRoute } from '#lib/server/routes/gameRouteShell.js';

export const GET: RequestHandler = handleGameIdRoute('getting macro history', async ({ gameId, platform }) => {
    const resolved = await resolveMacroHistoryData(gameId, platform);
    if (resolved.kind === 'notFound') {
        return json({ error: 'Game not found' }, { status: 404 });
    }
    if (resolved.kind === 'stateMissing') {
        return json({ error: 'Game state not initialized' }, { status: 500 });
    }
    return json(formatMacroHistoryResponse(resolved.macroHistory, resolved.currentDate));
});
