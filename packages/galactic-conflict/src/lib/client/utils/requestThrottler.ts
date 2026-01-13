/**
 * Request throttler to prevent hitting rate limits
 * Limits request frequency and queues requests when rate limit is exceeded
 */

type QueuedRequest<T> = {
    fn: () => Promise<T>;
    resolve: (value: T) => void;
    reject: (error: Error) => void;
};

export class RequestThrottler {
    private queue: QueuedRequest<any>[] = [];
    private processing = false;
    private lastRequestTime = 0;
    private readonly minDelayMs: number;

    /**
     * @param minDelayMs Minimum delay between requests in milliseconds
     */
    constructor(minDelayMs: number = 500) {
        this.minDelayMs = minDelayMs;
    }

    /**
     * Execute a request with throttling
     * Queues the request if rate limit would be exceeded
     */
    async throttle<T>(fn: () => Promise<T>): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            this.queue.push({ fn, resolve, reject });
            this.processQueue();
        });
    }

    /**
     * Process the queue of requests
     */
    private async processQueue(): Promise<void> {
        if (this.processing || this.queue.length === 0) {
            return;
        }

        this.processing = true;

        while (this.queue.length > 0) {
            const queued = this.queue.shift()!;
            const now = Date.now();
            const timeSinceLastRequest = now - this.lastRequestTime;
            const delayNeeded = Math.max(0, this.minDelayMs - timeSinceLastRequest);

            if (delayNeeded > 0) {
                await new Promise(resolve => setTimeout(resolve, delayNeeded));
            }

            try {
                this.lastRequestTime = Date.now();
                const result = await queued.fn();
                queued.resolve(result);
            } catch (error) {
                queued.reject(error instanceof Error ? error : new Error(String(error)));
            }
        }

        this.processing = false;
    }

    /**
     * Get the current queue length
     */
    getQueueLength(): number {
        return this.queue.length;
    }

    /**
     * Check if requests are currently being processed
     */
    isProcessing(): boolean {
        return this.processing;
    }
}
