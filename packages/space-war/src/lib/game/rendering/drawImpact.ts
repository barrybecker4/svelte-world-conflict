const PHOTON_IMPACT_DURATION_MS = 350;
const SPARK_COUNT = 8;

export function isPhotonImpactAlive(effect: ImpactEffect, now: number): boolean {
    return now - effect.startedAt < PHOTON_IMPACT_DURATION_MS;
}

export interface ImpactSpawn {
    x: number;
    y: number;
}

interface ImpactParticle {
    angle: number;
    speed: number;
    size: number;
}

export interface ImpactEffect {
    x: number;
    y: number;
    startedAt: number;
    particles: ImpactParticle[];
}

function seededRandom(seed: number): number {
    const x = Math.sin(seed * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
}

export function createPhotonImpact(x: number, y: number, now = performance.now()): ImpactEffect {
    const particles: ImpactParticle[] = [];
    for (let i = 0; i < SPARK_COUNT; i++) {
        const seed = i + x * 0.1 + y * 0.1;
        particles.push({
            angle: (Math.PI * 2 * i) / SPARK_COUNT + seededRandom(seed) * 0.6,
            speed: 2 + seededRandom(seed + 1) * 3,
            size: 1.2 + seededRandom(seed + 2) * 1.8
        });
    }
    return { x, y, startedAt: now, particles };
}

export function updateAndDrawPhotonImpact(
    ctx: CanvasRenderingContext2D,
    effect: ImpactEffect,
    now: number
): boolean {
    const age = now - effect.startedAt;
    if (age >= PHOTON_IMPACT_DURATION_MS) return false;

    const t = age / PHOTON_IMPACT_DURATION_MS;
    const { x, y, particles } = effect;

    if (age < 80) {
        const flashAlpha = 1 - age / 80;
        const flashRadius = 4 + age * 0.15;
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, flashRadius);
        gradient.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
        gradient.addColorStop(0.4, `rgba(251, 191, 36, ${flashAlpha * 0.85})`);
        gradient.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x, y, flashRadius, 0, Math.PI * 2);
        ctx.fill();
    }

    const ringT = Math.min(1, age / 200);
    if (ringT < 1) {
        const radius = 2 + ringT * 14;
        const alpha = (1 - ringT) * 0.75;
        ctx.strokeStyle = `rgba(254, 240, 138, ${alpha})`;
        ctx.lineWidth = Math.max(0.2, 1.5 - ringT);
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.stroke();
    }

    for (const particle of particles) {
        const dist = particle.speed * age * 0.06 * (1 - t * 0.4);
        const px = x + Math.cos(particle.angle) * dist;
        const py = y + Math.sin(particle.angle) * dist;
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.fillStyle = '#fef08a';
        ctx.shadowColor = '#facc15';
        ctx.shadowBlur = 4;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.4, particle.size * (1 - t * 0.5)), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
    }

    return true;
}
