import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';
import { holeCentersForPlayers } from '#lib/game/simulation/arenaLayout.js';
import { unpackSoupBase64 } from '#lib/mpm/index.js';

export const STEAL_FEEDBACK_DEBOUNCE_MS = 2000;

export interface StealPopupEvent {
    holeIndex: number;
    amount: number;
    /** Compact player/soup color index of the liquid being stolen. */
    sourceColorIndex: number;
}

export interface StealFeedbackTrackerOptions {
    onEmit: (event: StealPopupEvent) => void;
    debounceMs?: number;
    now?: () => number;
}

interface HoleBucket {
    pending: number;
    /** Votes for source color index → count seen near the hole. */
    colorVotes: Map<number, number>;
    timer: ReturnType<typeof setTimeout> | null;
}

/**
 * Tracks stealVolume totals from tick snapshots, aggregates per-hole deltas
 * for `debounceMs`, then emits a single +N popup event per window.
 */
export class StealFeedbackTracker {
    private readonly onEmit: (event: StealPopupEvent) => void;
    private readonly debounceMs: number;
    private lastSteal: number[] = [];
    private hydrated = false;
    private readonly buckets = new Map<number, HoleBucket>();
    private readonly lastSourceColor = new Map<number, number>();

    constructor(opts: StealFeedbackTrackerOptions) {
        this.onEmit = opts.onEmit;
        this.debounceMs = opts.debounceMs ?? STEAL_FEEDBACK_DEBOUNCE_MS;
    }

    observe(state: SplashState): void {
        const volumes = state.players.map(p => p.stealVolume);

        if (!this.hydrated) {
            this.lastSteal = volumes;
            this.hydrated = true;
            return;
        }

        if (state.phase !== 'playing') {
            this.lastSteal = volumes;
            return;
        }

        if (volumes.length !== this.lastSteal.length) {
            this.lastSteal = volumes;
            return;
        }

        for (let hole = 0; hole < volumes.length; hole++) {
            const cur = volumes[hole]!;
            const prev = this.lastSteal[hole]!;
            const delta = cur - prev;
            this.lastSteal[hole] = cur;
            if (delta <= 0) continue;

            const inferred = inferIncomingColorIndex(state, hole);
            if (inferred != null) {
                this.lastSourceColor.set(hole, inferred);
            }
            const sourceColorIndex =
                inferred ??
                this.lastSourceColor.get(hole) ??
                fallbackSourceColorIndex(hole, volumes.length);

            this.accumulate(hole, delta, sourceColorIndex);
        }
    }

    destroy(): void {
        for (const bucket of this.buckets.values()) {
            if (bucket.timer) clearTimeout(bucket.timer);
        }
        this.buckets.clear();
    }

    private accumulate(hole: number, delta: number, sourceColorIndex: number): void {
        let bucket = this.buckets.get(hole);
        if (!bucket) {
            bucket = { pending: 0, colorVotes: new Map(), timer: null };
            this.buckets.set(hole, bucket);
        }

        bucket.pending += delta;
        bucket.colorVotes.set(
            sourceColorIndex,
            (bucket.colorVotes.get(sourceColorIndex) ?? 0) + delta
        );

        if (bucket.timer) return;

        bucket.timer = setTimeout(() => {
            this.flush(hole);
        }, this.debounceMs);
    }

    private flush(hole: number): void {
        const bucket = this.buckets.get(hole);
        if (!bucket) return;
        bucket.timer = null;

        const amount = Math.floor(bucket.pending);
        const sourceColorIndex =
            majorityColorVote(bucket.colorVotes) ??
            this.lastSourceColor.get(hole) ??
            fallbackSourceColorIndex(hole, this.lastSteal.length);

        bucket.pending = 0;
        bucket.colorVotes.clear();

        if (amount <= 0) return;

        this.lastSourceColor.set(hole, sourceColorIndex);
        this.onEmit({ holeIndex: hole, amount, sourceColorIndex });
    }
}

/** Pick the most-voted source color; ties prefer the lower index. */
export function majorityColorVote(votes: Map<number, number>): number | null {
    let best: number | null = null;
    let bestCount = 0;
    for (const [color, count] of votes) {
        if (best === null || count > bestCount || (count === bestCount && color < best)) {
            best = color;
            bestCount = count;
        }
    }
    return best;
}

/**
 * Sample soup particles near a hole mouth; return the dominant foreign color
 * (liquid that is not the hole's own color).
 */
export function inferIncomingColorIndex(state: SplashState, holeIndex: number): number | null {
    const soupB64 = state.fluid.soupB64;
    if (!soupB64 || state.fluid.particleCount <= 0) return null;

    const n = state.settings.gridN;
    const centers = holeCentersForPlayers(state.players.length, n);
    const cx = centers[holeIndex];
    if (cx === undefined) return null;

    let soup;
    try {
        soup = unpackSoupBase64(soupB64);
    } catch {
        return null;
    }

    const holeR = SPLASH_CONSTANTS.HOLE_RADIUS_CELLS;
    const votes = new Map<number, number>();
    const yMax = (holeR * 2.5) / n;
    const xHalf = (holeR + 1.5) / n;
    const holeX = (cx + 0.5) / n;

    for (let i = 0; i < soup.count; i++) {
        const color = soup.color[i]!;
        if (color === holeIndex) continue;
        if (soup.y[i]! > yMax) continue;
        if (Math.abs(soup.x[i]! - holeX) > xHalf) continue;
        votes.set(color, (votes.get(color) ?? 0) + 1);
    }

    return majorityColorVote(votes);
}

export function fallbackSourceColorIndex(holeIndex: number, playerCount: number): number {
    if (playerCount <= 1) return holeIndex;
    return (holeIndex + 1) % playerCount;
}

/** Convert hole grid column to viewport (fixed) coordinates using the arena canvas. */
export function holeScreenPosition(
    canvas: HTMLCanvasElement,
    holeIndex: number,
    playerCount: number,
    gridN: number
): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    const centers = holeCentersForPlayers(playerCount, gridN);
    const cx = centers[holeIndex] ?? gridN / 2;
    const cellW = rect.width / gridN;
    const cellH = rect.height / gridN;
    return {
        x: rect.left + (cx + 0.5) * cellW,
        y: rect.top + rect.height - cellH * 1.25
    };
}
