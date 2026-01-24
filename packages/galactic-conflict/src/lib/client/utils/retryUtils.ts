/**
 * Retry utilities for API requests
 */

/**
 * Retry a request with exponential backoff when rate limited
 */
export async function retryWithBackoff(
    fn: () => Promise<Response>,
    maxRetries: number = 3,
    baseDelayMs: number = 500
): Promise<Response> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            const response = await fn();

            // If we get a 429, check if we should retry
            if (response.status === 429 && attempt < maxRetries) {
                // Check for Retry-After header
                const retryAfter = response.headers.get('Retry-After');
                let delayMs: number;

                if (retryAfter) {
                    // Parse Retry-After header (can be seconds or HTTP date)
                    const retryAfterSeconds = parseInt(retryAfter, 10);
                    if (!isNaN(retryAfterSeconds)) {
                        delayMs = retryAfterSeconds * 1000;
                    } else {
                        // Try parsing as HTTP date
                        const retryDate = new Date(retryAfter).getTime();
                        const now = Date.now();
                        delayMs = Math.max(0, retryDate - now);
                    }
                    // Use exponential backoff if Retry-After is too short
                    delayMs = Math.max(delayMs, baseDelayMs * Math.pow(2, attempt));
                } else {
                    // Exponential backoff: 500ms, 1000ms, 2000ms
                    delayMs = baseDelayMs * Math.pow(2, attempt);
                }

                await new Promise(resolve => setTimeout(resolve, delayMs));
                continue; // Retry
            }

            return response;
        } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error));
            // Don't retry on non-429 errors
            throw lastError;
        }
    }

    // If we exhausted retries, throw the last error
    throw lastError || new Error('Request failed after retries');
}
