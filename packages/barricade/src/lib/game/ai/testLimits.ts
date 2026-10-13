/** Minimax golden/worker tests need more time on Cloudflare Pages and other CI runners. */
export const ciSlowRunner = process.env.CI === 'true';

/** Per-test timeout for a single sync search at `depth` (optionally scaled for multiple runs). */
export function aiSearchTimeoutMs(depth: number, searches = 1): number {
    const perSearch = ciSlowRunner
        ? depth >= 3
            ? 60_000
            : depth >= 2
              ? 20_000
              : 8_000
        : depth >= 3
          ? 30_000
          : depth >= 2
            ? 10_000
            : 5_000;
    return perSearch * searches;
}

/** Golden cases run search plus a confirming minimax pass at depth - 1. */
export function goldenSearchTimeoutMs(depth: number): number {
    return aiSearchTimeoutMs(depth, ciSlowRunner ? 2 : 1.5);
}
