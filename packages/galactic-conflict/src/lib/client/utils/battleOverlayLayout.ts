import type { BattleAnimationState } from '$lib/client/stores/battleAnimationStore';
import type { Planet } from '$lib/game/entities/gameTypes';
import { GALACTIC_CONSTANTS } from '$lib/game/constants/gameConstants';

const PADDING = 8;
const MAX_NUDGE_ITERATIONS = 20;

export interface BattleOverlayPosition {
    x: number;
    y: number;
    below: boolean;
}

function getPreferredPosition(
    planet: Planet,
    overlayWidth: number,
    overlayHeight: number
): { x: number; y: number; below: boolean } {
    const rawOverlayX = planet.position.x - overlayWidth / 2;
    const rawOverlayY = planet.position.y - overlayHeight - 22;
    const below = rawOverlayY < 10;
    const x = Math.max(
        10,
        Math.min(rawOverlayX, GALACTIC_CONSTANTS.GALAXY_WIDTH - overlayWidth - 10)
    );
    const y = rawOverlayY < 10 ? planet.position.y + 40 : rawOverlayY;
    return { x, y, below };
}

function rectsOverlap(
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    bx: number,
    by: number,
    bw: number,
    bh: number,
    padding: number
): boolean {
    const gap = padding;
    return (
        ax < bx + bw + gap &&
        ax + aw + gap > bx &&
        ay < by + bh + gap &&
        ay + ah + gap > by
    );
}

function clampToBounds(
    x: number,
    y: number,
    overlayWidth: number,
    overlayHeight: number
): { x: number; y: number } {
    return {
        x: Math.max(
            10,
            Math.min(x, GALACTIC_CONSTANTS.GALAXY_WIDTH - overlayWidth - 10)
        ),
        y: Math.max(
            10,
            Math.min(y, GALACTIC_CONSTANTS.GALAXY_HEIGHT - overlayHeight - 10)
        )
    };
}

/**
 * Compute non-overlapping positions for all battle overlays.
 * Uses preferred position (above planet, or below if near top) then nudges
 * overlapping overlays vertically then horizontally, clamped to galaxy bounds.
 */
export function computeBattleOverlayPositions(
    animations: Map<string, BattleAnimationState>,
    planets: Planet[],
    overlayWidth: number,
    overlayHeight: number
): Map<string, BattleOverlayPosition> {
    const result = new Map<string, BattleOverlayPosition>();
    if (animations.size === 0) return result;

    const planetById = new Map(planets.map(p => [p.id, p]));
    const entries: { replayId: string; planet: Planet; preferred: BattleOverlayPosition }[] = [];

    for (const [replayId, state] of animations) {
        const planet = planetById.get(state.replay.planetId);
        if (!planet) continue;
        const preferred = getPreferredPosition(planet, overlayWidth, overlayHeight);
        entries.push({ replayId, planet, preferred });
    }

    entries.sort((a, b) => {
        const dy = a.preferred.y - b.preferred.y;
        if (dy !== 0) return dy;
        const dx = a.preferred.x - b.preferred.x;
        if (dx !== 0) return dx;
        return a.replayId.localeCompare(b.replayId);
    });

    const placed: { x: number; y: number }[] = [];

    for (const { replayId, preferred } of entries) {
        let x = preferred.x;
        let y = preferred.y;
        const below = preferred.below;
        let iterations = 0;
        const step = overlayHeight + PADDING;

        while (iterations < MAX_NUDGE_ITERATIONS) {
            const overlaps = placed.some(
                p =>
                    rectsOverlap(
                        x,
                        y,
                        overlayWidth,
                        overlayHeight,
                        p.x,
                        p.y,
                        overlayWidth,
                        overlayHeight,
                        PADDING
                    )
            );
            if (!overlaps) break;

            if (iterations % 2 === 0) {
                y = Math.max(10, y - step);
            } else if (iterations % 2 === 1) {
                y = Math.min(
                    GALACTIC_CONSTANTS.GALAXY_HEIGHT - overlayHeight - 10,
                    y + step
                );
            }
            const clamped = clampToBounds(x, y, overlayWidth, overlayHeight);
            x = clamped.x;
            y = clamped.y;
            iterations++;
        }

        if (iterations >= MAX_NUDGE_ITERATIONS) {
            const hStep = overlayWidth + PADDING;
            for (let i = 0; i < 5; i++) {
                const tx = preferred.x + (i % 2 === 0 ? 1 : -1) * Math.ceil((i + 1) / 2) * hStep;
                const ty = preferred.y;
                const clamped = clampToBounds(tx, ty, overlayWidth, overlayHeight);
                const noOverlap = !placed.some(
                    p =>
                        rectsOverlap(
                            clamped.x,
                            clamped.y,
                            overlayWidth,
                            overlayHeight,
                            p.x,
                            p.y,
                            overlayWidth,
                            overlayHeight,
                            PADDING
                        )
                );
                if (noOverlap) {
                    x = clamped.x;
                    y = clamped.y;
                    break;
                }
            }
        }

        const final = clampToBounds(x, y, overlayWidth, overlayHeight);
        result.set(replayId, {
            x: final.x,
            y: final.y,
            below
        });
        placed.push({ x: final.x, y: final.y });
    }

    return result;
}
