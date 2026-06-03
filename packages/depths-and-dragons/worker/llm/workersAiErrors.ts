export const WORKERS_AI_AUTH_EXPIRED_MESSAGE =
    'Workers AI session expired (local dev). Restart the session worker (`npm run dev:depths-session`) or run `npx wrangler login`, then try your action again.';

const AUTH_EXPIRED_PATTERN = /error\s+code:\s*1031\b/i;
const MODERATION_FLAGGED_PATTERN = /error\s+code:\s*3030\b|flagged|nsfw content/i;

export function isWorkersAiAuthExpired(error: unknown): boolean {
    if (error == null) return false;
    if (typeof error === 'object') {
        const code = (error as { code?: unknown }).code;
        if (code === 1031 || code === '1031') return true;
    }
    const message = error instanceof Error ? error.message : String(error);
    return AUTH_EXPIRED_PATTERN.test(message);
}

export function isWorkersAiModerationFlagged(error: unknown): boolean {
    if (error == null) return false;
    if (typeof error === 'object') {
        const code = (error as { code?: unknown }).code;
        if (code === 3030 || code === '3030') return true;
    }
    const message = error instanceof Error ? error.message : String(error);
    return MODERATION_FLAGGED_PATTERN.test(message);
}

export function rethrowWorkersAiError(error: unknown): never {
    if (isWorkersAiAuthExpired(error)) {
        throw new Error(WORKERS_AI_AUTH_EXPIRED_MESSAGE);
    }
    throw error instanceof Error ? error : new Error(String(error));
}

export async function runWorkersAi<T>(ai: Ai, model: string, inputs: object): Promise<T> {
    try {
        return (await ai.run(model, inputs as Record<string, unknown>)) as T;
    } catch (e) {
        rethrowWorkersAiError(e);
    }
}

export async function runWorkersAiMultipart<T>(
    ai: Ai,
    model: string,
    form: FormData
): Promise<T> {
    const formResponse = new Response(form);
    const formStream = formResponse.body;
    const formContentType = formResponse.headers.get('content-type');
    if (!formStream || !formContentType) {
        throw new Error('Failed to serialize multipart form for Workers AI');
    }
    try {
        return (await ai.run(model, {
            multipart: {
                body: formStream,
                contentType: formContentType
            }
        })) as T;
    } catch (e) {
        rethrowWorkersAiError(e);
    }
}
