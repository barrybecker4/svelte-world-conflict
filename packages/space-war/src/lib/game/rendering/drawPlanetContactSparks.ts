import type { ShipPlanetContact } from '#lib/game/simulation/collisions.js';

const SPARK_COUNT = 6;

function seededRandom(seed: number): number {
    const x = Math.sin(seed * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
}

export function drawPlanetContactSparks(
    ctx: CanvasRenderingContext2D,
    contacts: ShipPlanetContact[],
    now: number
): void {
    ctx.save();

    for (const contact of contacts) {
        const { contactX, contactY, normalX, normalY, shipSlotIndex } = contact;
        const tangentX = -normalY;
        const tangentY = normalX;

        const pulse = 0.45 + 0.55 * Math.sin(now * 0.04 + shipSlotIndex);
        const glowRadius = 3 + pulse * 2.5;
        const gradient = ctx.createRadialGradient(contactX, contactY, 0, contactX, contactY, glowRadius);
        gradient.addColorStop(0, `rgba(254, 240, 138, ${0.55 * pulse})`);
        gradient.addColorStop(0.5, `rgba(249, 115, 22, ${0.3 * pulse})`);
        gradient.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(contactX, contactY, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        for (let i = 0; i < SPARK_COUNT; i++) {
            const seed = shipSlotIndex * 17 + i * 3 + Math.floor(contactX) + Math.floor(contactY);
            const phase = now * 0.025 + seededRandom(seed) * Math.PI * 2;
            const flicker = 0.35 + 0.65 * ((Math.sin(phase) + 1) / 2);
            const spread = (seededRandom(seed + 2) - 0.5) * 1.4;
            const dirX = normalX * 0.55 + tangentX * spread;
            const dirY = normalY * 0.55 + tangentY * spread;
            const len = Math.hypot(dirX, dirY) || 1;
            const nx = dirX / len;
            const ny = dirY / len;
            const dist = (4 + seededRandom(seed + 3) * 10) * flicker;
            const px = contactX + nx * dist;
            const py = contactY + ny * dist;
            const size = (0.8 + seededRandom(seed + 4) * 1.4) * flicker;

            ctx.globalAlpha = flicker * 0.9;
            ctx.fillStyle = seededRandom(seed + 5) > 0.35 ? '#fef08a' : '#fb923c';
            ctx.shadowColor = '#f97316';
            ctx.shadowBlur = 5;
            ctx.beginPath();
            ctx.arc(px, py, size, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.restore();
}
