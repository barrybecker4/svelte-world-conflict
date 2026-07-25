const IMPACT_DURATION_MS = 500;
const SPARK_COUNT = 14;

export interface ImpactSpawn {
    x: number;
    y: number;
    color: string;
    thickness: number;
}

interface ImpactParticle {
    angle: number;
    speed: number;
    size: number;
}

export interface ImpactEffect {
    x: number;
    y: number;
    color: string;
    thickness: number;
    startedAt: number;
    particles: ImpactParticle[];
}

function seededRandom(seed: number): number {
    const x = Math.sin(seed * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
}

export function createImpact(
    x: number,
    y: number,
    color: string,
    thickness: number,
    now = performance.now()
): ImpactEffect {
    const scale = Math.max(4, thickness);
    const particles: ImpactParticle[] = [];
    for (let i = 0; i < SPARK_COUNT; i++) {
        const seed = i + x * 0.1 + y * 0.1;
        particles.push({
            angle: (Math.PI * 2 * i) / SPARK_COUNT + seededRandom(seed) * 0.7,
            speed: (1.8 + seededRandom(seed + 1) * 3.2) * (scale / 8),
            size: (1.2 + seededRandom(seed + 2) * 2.2) * (scale / 10)
        });
    }
    return { x, y, color, thickness: scale, startedAt: now, particles };
}

export function updateAndDrawImpact(
    ctx: CanvasRenderingContext2D,
    effect: ImpactEffect,
    now: number
): boolean {
    const age = now - effect.startedAt;
    if (age >= IMPACT_DURATION_MS) return false;

    const t = age / IMPACT_DURATION_MS;
    const { x, y, color, thickness, particles } = effect;
    const flashMs = 140;

    ctx.save();

    if (age < flashMs) {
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

    const ringT = Math.min(1, age / 320);
    if (ringT < 1) {
        const radius = thickness * 0.4 + ringT * thickness * 2.2;
        const alpha = (1 - ringT) * 0.9;
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.lineWidth = Math.max(0.5, thickness * 0.25 * (1 - ringT));
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.stroke();
    }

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

    ctx.restore();
    return true;
}
