export const WORKERS_AI_AUTH_EXPIRED_MESSAGE =
    'Workers AI session expired (local dev). Restart the session worker (`npm run dev:depths-session`) or run `npx wrangler login`, then try your action again.';

const AUTH_EXPIRED_PATTERN = /error\s+code:\s*1031\b/i;

export function isWorkersAiAuthExpired(error: unknown): boolean {
    if (error == null) return false;
    if (typeof error === 'object') {
        const code = (error as { code?: unknown }).code;
        if (code === 1031 || code === '1031') return true;
    }
    const message = error instanceof Error ? error.message : String(error);
    return AUTH_EXPIRED_PATTERN.test(message);
}

export function rethrowWorkersAiError(error: unknown): never {
    if (isWorkersAiAuthExpired(error)) {
        throw new Error(WORKERS_AI_AUTH_EXPIRED_MESSAGE);
    }
    throw error instanceof Error ? error : new Error(String(error));
}

export async function runWorkersAi<T>(ai: Ai, model: string, inputs: object): Promise<T> {
    try {
        return (await ai.run(model, inputs)) as T;
    } catch (e) {
        rethrowWorkersAiError(e);
    }
}
