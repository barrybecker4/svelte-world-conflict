import { handleFeedback, type FeedbackPlatform } from '../feedback/feedbackHandler';
import { jsonResponse } from '../jsonResponse';

export function createFeedbackPostHandler() {
    return async ({ request, platform }: { request: Request; platform: unknown }): Promise<Response> => {
        const result = await handleFeedback(request, platform as FeedbackPlatform | undefined);
        return jsonResponse(result.body, result.status);
    };
}
