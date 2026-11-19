import type { ExplosionEvent } from '#lib/game/entities/gameTypes.js';

export interface ScorchStamp {
    x: number;
    y: number;
    scale: number;
    rotation: number;
    stampedAt: number;
}

/** Drop seen-explosion ids that are no longer live (avoids wipe → re-stamp). */
export function pruneSeenExplosions(
    seen: Set<string>,
    explosions: readonly ExplosionEvent[]
): void {
    if (seen.size === 0) return;
    const live = new Set(explosions.map(e => e.id));
    for (const id of seen) {
        if (!live.has(id)) seen.delete(id);
    }
}

export function scorchStampScale(size: ExplosionEvent['size'], decalResolution: number): number {
    const base = size === 'large' ? 2.6 : size === 'medium' ? 1.45 : 1.05;
    return base * decalResolution;
}

export function scorchFadeAlpha(stampedAt: number, now: number, fadeMs: number): number {
    return Math.max(0, 1 - (now - stampedAt) / fadeMs);
}

export function filterLiveScorchStamps(
    stamps: ScorchStamp[],
    now: number,
    fadeMs: number
): ScorchStamp[] {
    return stamps.filter(s => now - s.stampedAt < fadeMs);
}
