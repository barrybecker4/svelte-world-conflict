import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError, parseValidGameIdParam, requirePlatform } from '$lib/server/api-utils';
import { formatMacroHistoryResponse } from '$lib/server/routes/macroHistoryHelpers';
import { resolveMacroHistoryData } from '$lib/server/routes/macroHistoryResolver';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const parsed = parseValidGameIdParam(params.gameId);
        if (!parsed.ok) {
            return parsed.response;
        }
        const resolved = await resolveMacroHistoryData(parsed.gameId, validPlatform);
        if (resolved.kind === 'notFound') {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (resolved.kind === 'stateMissing') {
            return json({ error: 'Game state not initialized' }, { status: 500 });
        }
        return json(formatMacroHistoryResponse(resolved.macroHistory, resolved.currentDate));
    } catch (error) {
        return handleApiError(error, 'getting macro history', {
            gameId: params.gameId,
            platform
        });
    }
};
