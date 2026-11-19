import {
    SPARK_COUNT,
    type ImpactEffect,
    type ImpactParticle
} from '#lib/game/rendering/effects/impactTypes.js';

function seededRandom(seed: number): number {
    const x = Math.sin(seed * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
}

function buildImpactParticles(x: number, y: number, scale: number): ImpactParticle[] {
    const particles: ImpactParticle[] = [];
    for (let i = 0; i < SPARK_COUNT; i++) {
        const seed = i + x * 0.1 + y * 0.1;
        particles.push({
            angle: (Math.PI * 2 * i) / SPARK_COUNT + seededRandom(seed) * 0.7,
            speed: (1.8 + seededRandom(seed + 1) * 3.2) * (scale / 8),
            size: (1.2 + seededRandom(seed + 2) * 2.2) * (scale / 10)
        });
    }
    return particles;
}

export function createImpact(
    x: number,
    y: number,
    color: string,
    thickness: number,
    now = performance.now()
): ImpactEffect {
    const scale = Math.max(4, thickness);
    return {
        x,
        y,
        color,
        thickness: scale,
        startedAt: now,
        particles: buildImpactParticles(x, y, scale)
    };
}
