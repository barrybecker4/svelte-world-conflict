export interface FetchWithConflictRetryOptions {
    maxRetries?: number;
    onBeforeRetry?: () => Promise<void>;
}

const DEFAULT_MAX_RETRIES = 3;

/**
 * Fetch with retry on 409 Conflict (e.g. version conflict). Uses exponential backoff.
 */
export async function fetchWithConflictRetry(
    url: string,
    init?: RequestInit,
    options: FetchWithConflictRetryOptions = {}
): Promise<Response> {
    const { maxRetries = DEFAULT_MAX_RETRIES, onBeforeRetry } = options;

    let lastResponse: Response | null = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        lastResponse = await fetch(url, init);

        if (lastResponse.status !== 409 || attempt === maxRetries) {
            return lastResponse;
        }

        const delayMs = 50 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        if (onBeforeRetry) {
            await onBeforeRetry();
        }
    }

    return lastResponse!;
}
