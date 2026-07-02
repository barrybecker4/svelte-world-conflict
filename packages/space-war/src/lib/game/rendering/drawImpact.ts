const PHOTON_IMPACT_DURATION_MS = 350;
const PHASER_IMPACT_DURATION_MS = 200;
const SPARK_COUNT = 8;
const PHASER_SPARK_COUNT = 6;

export function isPhotonImpactAlive(effect: ImpactEffect, now: number): boolean {
    const duration = effect.variant === 'phaser' ? PHASER_IMPACT_DURATION_MS : PHOTON_IMPACT_DURATION_MS;
    return now - effect.startedAt < duration;
}

export interface ImpactSpawn {
    x: number;
    y: number;
    variant?: 'photon' | 'phaser';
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
    variant: 'photon' | 'phaser';
}

function seededRandom(seed: number): number {
    const x = Math.sin(seed * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
}

function createImpactParticles(
    x: number,
    y: number,
    count: number,
    speedMin: number,
    speedRange: number,
    sizeMin: number,
    sizeRange: number
): ImpactParticle[] {
    const particles: ImpactParticle[] = [];
    for (let i = 0; i < count; i++) {
        const seed = i + x * 0.1 + y * 0.1;
        particles.push({
            angle: (Math.PI * 2 * i) / count + seededRandom(seed) * 0.6,
            speed: speedMin + seededRandom(seed + 1) * speedRange,
            size: sizeMin + seededRandom(seed + 2) * sizeRange
        });
    }
    return particles;
}

export function createPhotonImpact(x: number, y: number, now = performance.now()): ImpactEffect {
    return {
        x,
        y,
        startedAt: now,
        variant: 'photon',
        particles: createImpactParticles(x, y, SPARK_COUNT, 2, 3, 1.2, 1.8)
    };
}

export function createPhaserImpact(x: number, y: number, now = performance.now()): ImpactEffect {
    return {
        x,
        y,
        startedAt: now,
        variant: 'phaser',
        particles: createImpactParticles(x, y, PHASER_SPARK_COUNT, 1.5, 2, 0.8, 1.2)
    };
}

export function updateAndDrawPhotonImpact(
    ctx: CanvasRenderingContext2D,
    effect: ImpactEffect,
    now: number
): boolean {
    const duration = effect.variant === 'phaser' ? PHASER_IMPACT_DURATION_MS : PHOTON_IMPACT_DURATION_MS;
    const age = now - effect.startedAt;
    if (age >= duration) return false;

    const t = age / duration;
    const { x, y, particles, variant } = effect;
    const isPhaser = variant === 'phaser';

    if (age < (isPhaser ? 60 : 80)) {
        const flashWindow = isPhaser ? 60 : 80;
        const flashAlpha = 1 - age / flashWindow;
        const flashRadius = (isPhaser ? 3 : 4) + age * (isPhaser ? 0.12 : 0.15);
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, flashRadius);
        if (isPhaser) {
            gradient.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
            gradient.addColorStop(0.4, `rgba(96, 165, 250, ${flashAlpha * 0.9})`);
            gradient.addColorStop(1, 'rgba(59, 130, 246, 0)');
        } else {
            gradient.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
            gradient.addColorStop(0.4, `rgba(251, 191, 36, ${flashAlpha * 0.85})`);
            gradient.addColorStop(1, 'rgba(249, 115, 22, 0)');
        }
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x, y, flashRadius, 0, Math.PI * 2);
        ctx.fill();
    }

    const ringT = Math.min(1, age / (isPhaser ? 140 : 200));
    if (ringT < 1) {
        const radius = 2 + ringT * (isPhaser ? 10 : 14);
        const alpha = (1 - ringT) * 0.75;
        ctx.strokeStyle = isPhaser ? `rgba(147, 197, 253, ${alpha})` : `rgba(254, 240, 138, ${alpha})`;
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
        ctx.fillStyle = isPhaser ? '#bfdbfe' : '#fef08a';
        ctx.shadowColor = isPhaser ? '#60a5fa' : '#facc15';
        ctx.shadowBlur = 4;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.4, particle.size * (1 - t * 0.5)), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
    }

    return true;
}
