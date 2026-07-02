import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { unwrapNearReference } from '$lib/game/simulation/toroidal';

export interface Star {
    x: number;
    y: number;
    radius: number;
    alpha: number;
    tint: 'white' | 'cyan';
}

const STAR_CACHE = new Map<string, Star[]>();

const MIN_STARS = 400;
const MAX_STARS = 8000;
const STAR_AREA_DIVISOR = 12000;

export function getStarField(gameId: string, worldWidth: number, worldHeight: number): Star[] {
    const key = `${gameId}:${worldWidth}x${worldHeight}`;
    const cached = STAR_CACHE.get(key);
    if (cached) return cached;

    const stars = generateStarField(gameId, worldWidth, worldHeight);
    STAR_CACHE.set(key, stars);
    return stars;
}

export function generateStarField(gameId: string, worldWidth: number, worldHeight: number): Star[] {
    const count = Math.min(
        MAX_STARS,
        Math.max(MIN_STARS, Math.floor((worldWidth * worldHeight) / STAR_AREA_DIVISOR))
    );
    const rng = new RandomNumberGenerator(`sw-stars-${gameId}`);
    const margin = 40;
    const stars: Star[] = [];

    for (let i = 0; i < count; i++) {
        const roll = rng.next();
        stars.push({
            x: margin + rng.next() * (worldWidth - margin * 2),
            y: margin + rng.next() * (worldHeight - margin * 2),
            radius: roll < 0.08 ? 1.6 : roll < 0.35 ? 1.1 : 0.7,
            alpha: 0.25 + rng.next() * 0.65,
            tint: rng.next() < 0.12 ? 'cyan' : 'white'
        });
    }

    return stars;
}

export function drawStarField(
    ctx: CanvasRenderingContext2D,
    stars: Star[],
    refX: number,
    refY: number,
    cameraX: number,
    cameraY: number,
    viewportWidth: number,
    viewportHeight: number,
    worldWidth: number,
    worldHeight: number
): void {
    const margin = 4;

    for (const star of stars) {
        const { x: sx, y: sy } = unwrapNearReference(star.x, star.y, refX, refY, worldWidth, worldHeight);
        if (
            sx < cameraX - margin ||
            sx > cameraX + viewportWidth + margin ||
            sy < cameraY - margin ||
            sy > cameraY + viewportHeight + margin
        ) {
            continue;
        }

        const color = star.tint === 'cyan' ? '165, 243, 252' : '255, 255, 255';
        ctx.fillStyle = `rgba(${color}, ${star.alpha})`;
        ctx.fillRect(sx - star.radius / 2, sy - star.radius / 2, star.radius, star.radius);
    }
}
