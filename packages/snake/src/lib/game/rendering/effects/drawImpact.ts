import {
    IMPACT_DURATION_MS,
    impactStillAlive,
    type ImpactEffect
} from '#lib/game/rendering/effects/impactTypes.js';

function drawImpactFlash(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    thickness: number,
    age: number,
    flashMs: number
): void {
    if (age >= flashMs) return;
    const flashAlpha = 1 - age / flashMs;
    const flashRadius = thickness * 0.9 + age * 0.1;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, flashRadius);
    gradient.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
    gradient.addColorStop(0.4, `rgba(255, 180, 60, ${flashAlpha * 0.85})`);
    gradient.addColorStop(1, 'rgba(255, 100, 40, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, flashRadius, 0, Math.PI * 2);
    ctx.fill();
}

function drawImpactRing(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    thickness: number,
    age: number
): void {
    const ringT = Math.min(1, age / 320);
    if (ringT >= 1) return;
    const radius = thickness * 0.4 + ringT * thickness * 2.2;
    const alpha = (1 - ringT) * 0.9;
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = Math.max(0.5, thickness * 0.25 * (1 - ringT));
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
}

function drawImpactSparks(
    ctx: CanvasRenderingContext2D,
    effect: ImpactEffect,
    age: number,
    t: number
): void {
    const { x, y, color, particles } = effect;
    for (const particle of particles) {
        const dist = particle.speed * age * 0.07 * (1 - t * 0.3);
        const px = x + Math.cos(particle.angle) * dist;
        const py = y + Math.sin(particle.angle) * dist;
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 5;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.6, particle.size * (1 - t * 0.65)), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }
}

export function updateAndDrawImpact(
    ctx: CanvasRenderingContext2D,
    effect: ImpactEffect,
    now: number
): boolean {
    const age = now - effect.startedAt;
    if (!impactStillAlive(age)) return false;

    const t = age / IMPACT_DURATION_MS;
    const { x, y, thickness } = effect;

    ctx.save();
    drawImpactFlash(ctx, x, y, thickness, age, 140);
    drawImpactRing(ctx, x, y, thickness, age);
    drawImpactSparks(ctx, effect, age, t);
    ctx.restore();
    return true;
}
