export type SearchStyle = 'hard' | 'very_hard';

export type SearchContext = {
    style: SearchStyle;
    deadline: number;
    rng: () => number;
    nodes: number;
};

export const TIME_CHECK_INTERVAL = 256;

export function shouldAbortTiming(ctx: SearchContext): boolean {
    if (ctx.style !== 'very_hard') return false;
    ctx.nodes++;
    if (ctx.nodes % TIME_CHECK_INTERVAL !== 0) return false;
    return performance.now() >= ctx.deadline;
}
