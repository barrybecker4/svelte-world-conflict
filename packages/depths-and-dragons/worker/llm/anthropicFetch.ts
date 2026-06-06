const RETRYABLE_STATUSES = new Set([429, 503, 529]);
const MAX_ATTEMPTS = 4;
const MAX_DELAY_MS = 20_000;

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryDelayMs(res: Response, attempt: number): number {
    const retryAfter = res.headers.get('retry-after')?.trim();
    if (retryAfter) {
        const seconds = Number.parseFloat(retryAfter);
        if (Number.isFinite(seconds) && seconds > 0) {
            return Math.min(seconds * 1000, MAX_DELAY_MS);
        }
    }
    return Math.min(1000 * 2 ** attempt, MAX_DELAY_MS);
}

export function isAnthropicRateLimitError(message: string): boolean {
    return /\b429\b/.test(message) || /rate limit/i.test(message);
}

export async function anthropicFetch(url: string, init: RequestInit): Promise<Response> {
    let last: Response | undefined;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const res = await fetch(url, init);
        last = res;
        if (res.ok || !RETRYABLE_STATUSES.has(res.status) || attempt >= MAX_ATTEMPTS - 1) {
            return res;
        }
        await sleep(retryDelayMs(res, attempt));
    }
    return last!;
}

export async function anthropicErrorMessage(res: Response): Promise<string> {
    if (res.status === 429) {
        return 'Claude API rate limit — wait a moment and send your message again';
    }
    let detail = '';
    try {
        detail = (await res.text()).slice(0, 160);
    } catch {
        /* ignore */
    }
    return detail ? `Claude API error: ${res.status} (${detail})` : `Claude API error: ${res.status}`;
}
