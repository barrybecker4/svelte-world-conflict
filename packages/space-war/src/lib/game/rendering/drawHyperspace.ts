import type { HyperspacePhase } from '$lib/game/entities/gameTypes';

const PARTICLE_COUNT = 40;

interface HyperspaceParticle {
    localX: number;
    localY: number;
    scatterAngle: number;
    scatterDist: number;
    size: number;
    spark: boolean;
}

const HULL_VERTICES = [
    { x: 14, y: 0 },
    { x: -10, y: -8 },
    { x: -6, y: 0 },
    { x: -10, y: 8 }
];

function seededRandom(seed: number): number {
    const x = Math.sin(seed * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
}

function getParticles(slotIndex: number): HyperspaceParticle[] {
    const particles: HyperspaceParticle[] = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const seed = slotIndex * 97 + i * 13;
        const t = seededRandom(seed);
        const edge = Math.floor(seededRandom(seed + 1) * HULL_VERTICES.length);
        const next = (edge + 1) % HULL_VERTICES.length;
        const a = HULL_VERTICES[edge]!;
        const b = HULL_VERTICES[next]!;
        const localX = a.x + (b.x - a.x) * t + (seededRandom(seed + 2) - 0.5) * 4;
        const localY = a.y + (b.y - a.y) * t + (seededRandom(seed + 3) - 0.5) * 4;
        particles.push({
            localX,
            localY,
            scatterAngle: seededRandom(seed + 4) * Math.PI * 2,
            scatterDist: 18 + seededRandom(seed + 5) * 52,
            size: 1.2 + seededRandom(seed + 6) * 2.4,
            spark: seededRandom(seed + 7) > 0.55
        });
    }
    return particles;
}

function easeOutCubic(t: number): number {
    return 1 - (1 - t) ** 3;
}

function easeInCubic(t: number): number {
    return t ** 3;
}

function scatterScale(phase: HyperspacePhase, progress: number): number {
    if (phase === 'out') return easeOutCubic(progress);
    if (phase === 'in') return 1 - easeInCubic(progress);
    return 0;
}

export function getHyperspaceShipAlpha(phase: HyperspacePhase, progress: number): number {
    if (phase !== 'in') return 0;
    const t = (progress - 0.45) / 0.55;
    return Math.min(1, Math.max(0, t));
}

export function drawHyperspaceEffect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    color: string,
    glow: string,
    phase: HyperspacePhase,
    progress: number,
    slotIndex: number,
    now: number
): void {
    if (phase === null) return;

    const scale = scatterScale(phase, progress);
    const particles = getParticles(slotIndex);
    const hullAlpha = phase === 'out' ? Math.max(0, 1 - progress * 1.8) : getHyperspaceShipAlpha(phase, progress) * 0.35;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    if (hullAlpha > 0.02) {
        ctx.globalAlpha = hullAlpha;
        ctx.beginPath();
        ctx.moveTo(HULL_VERTICES[0]!.x, HULL_VERTICES[0]!.y);
        for (let i = 1; i < HULL_VERTICES.length; i++) {
            ctx.lineTo(HULL_VERTICES[i]!.x, HULL_VERTICES[i]!.y);
        }
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.shadowColor = glow;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
    }

    for (let i = 0; i < particles.length; i++) {
        const particle = particles[i]!;
        const spread = particle.scatterDist * scale;
        const px = particle.localX + Math.cos(particle.scatterAngle) * spread;
        const py = particle.localY + Math.sin(particle.scatterAngle) * spread;
        const twinkle = 0.65 + 0.35 * Math.sin(now / 35 + i * 1.7);
        const alpha =
            phase === 'out'
                ? (1 - progress * 0.35) * twinkle
                : (0.35 + progress * 0.65) * twinkle;

        ctx.globalAlpha = alpha;
        ctx.fillStyle = particle.spark ? '#fef9c3' : color;
        if (particle.spark) {
            ctx.shadowColor = glow;
            ctx.shadowBlur = 6;
        }
        ctx.beginPath();
        ctx.arc(px, py, particle.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    if (phase === 'out' && progress > 0.15) {
        const burstAlpha = Math.min(0.5, (progress - 0.15) * 0.8);
        const burstRadius = 8 + progress * 28;
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, burstRadius);
        gradient.addColorStop(0, `rgba(255, 255, 255, ${burstAlpha})`);
        gradient.addColorStop(0.4, `rgba(165, 243, 252, ${burstAlpha * 0.6})`);
        gradient.addColorStop(1, 'rgba(165, 243, 252, 0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(0, 0, burstRadius, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.restore();
}
