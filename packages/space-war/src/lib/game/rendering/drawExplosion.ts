const SHIP_EXPLOSION_DURATION_MS = 2000;
const SHIP_PARTICLE_COUNT = 44;
const SHIP_SMOKE_COUNT = 12;

export function isShipExplosionAlive(effect: ExplosionEffect, now: number): boolean {
    return now - effect.startedAt < SHIP_EXPLOSION_DURATION_MS;
}

export interface ExplosionSpawn {
    x: number;
    y: number;
    color: string;
}

interface Particle {
    angle: number;
    speed: number;
    size: number;
    isSpark: boolean;
}

interface SmokePuff {
    offsetX: number;
    offsetY: number;
    radius: number;
}

export interface ExplosionEffect {
    x: number;
    y: number;
    color: string;
    startedAt: number;
    particles: Particle[];
    smoke: SmokePuff[];
}

function seededRandom(seed: number): number {
    const x = Math.sin(seed * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
}

export function createShipExplosion(x: number, y: number, color: string, now = performance.now()): ExplosionEffect {
    const particles: Particle[] = [];
    for (let i = 0; i < SHIP_PARTICLE_COUNT; i++) {
        const seed = i + x * 0.1 + y * 0.1;
        particles.push({
            angle: (Math.PI * 2 * i) / SHIP_PARTICLE_COUNT + seededRandom(seed) * 0.5,
            speed: 4 + seededRandom(seed + 1) * 7,
            size: 3 + seededRandom(seed + 2) * 5,
            isSpark: seededRandom(seed + 3) > 0.45
        });
    }

    const smoke: SmokePuff[] = [];
    for (let i = 0; i < SHIP_SMOKE_COUNT; i++) {
        const seed = i * 7 + x + y;
        smoke.push({
            offsetX: (seededRandom(seed) - 0.5) * 24,
            offsetY: (seededRandom(seed + 1) - 0.5) * 20,
            radius: 10 + seededRandom(seed + 2) * 16
        });
    }

    return { x, y, color, startedAt: now, particles, smoke };
}

export function getExplosionShakeOffset(explosions: ExplosionEffect[], now: number): { x: number; y: number } {
    for (const effect of explosions) {
        const age = now - effect.startedAt;
        if (age < 350) {
            const intensity = 1 - age / 350;
            return {
                x: (Math.random() - 0.5) * 10 * intensity,
                y: (Math.random() - 0.5) * 10 * intensity
            };
        }
    }
    return { x: 0, y: 0 };
}

export function updateAndDrawExplosion(
    ctx: CanvasRenderingContext2D,
    effect: ExplosionEffect,
    now: number
): boolean {
    const age = now - effect.startedAt;
    if (age >= SHIP_EXPLOSION_DURATION_MS) return false;

    const t = age / SHIP_EXPLOSION_DURATION_MS;
    const { x, y, color, particles, smoke } = effect;

    if (age < 160) {
        const flashAlpha = 1 - age / 160;
        const flashRadius = 18 + age * 1.5;
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, flashRadius);
        gradient.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
        gradient.addColorStop(0.35, `rgba(251, 146, 60, ${flashAlpha * 0.9})`);
        gradient.addColorStop(0.7, `rgba(249, 115, 22, ${flashAlpha * 0.5})`);
        gradient.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x, y, flashRadius, 0, Math.PI * 2);
        ctx.fill();
    }

    const coreAlpha = Math.max(0, 1 - t * 1.4);
    if (coreAlpha > 0) {
        ctx.fillStyle = `rgba(254, 240, 138, ${coreAlpha * 0.8})`;
        ctx.beginPath();
        ctx.arc(x, y, 14 * (1 - t * 0.6), 0, Math.PI * 2);
        ctx.fill();
    }

    const ringColors = ['rgba(34, 211, 238, ', 'rgba(249, 115, 22, ', 'rgba(254, 240, 138, '];
    for (let i = 0; i < ringColors.length; i++) {
        const ringT = Math.max(0, Math.min(1, (age - i * 50) / 600));
        if (ringT <= 0 || ringT >= 1) continue;
        const radius = 12 + ringT * 72;
        const alpha = (1 - ringT) * 0.9;
        ctx.strokeStyle = `${ringColors[i]}${alpha})`;
        ctx.lineWidth = 4 - ringT * 2;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.stroke();
    }

    for (const particle of particles) {
        const dist = particle.speed * age * 0.08 * (1 - t * 0.35);
        const px = x + Math.cos(particle.angle) * dist;
        const py = y + Math.sin(particle.angle) * dist;
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = particle.isSpark ? '#fef08a' : color;
        if (particle.isSpark) {
            ctx.shadowColor = '#facc15';
            ctx.shadowBlur = 8;
        }
        ctx.beginPath();
        ctx.arc(px, py, particle.size * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
    }

    for (const puff of smoke) {
        const smokeAge = Math.max(0, age - 80);
        const smokeT = smokeAge / (SHIP_EXPLOSION_DURATION_MS - 80);
        if (smokeT >= 1) continue;
        const sx = x + puff.offsetX + smokeAge * 0.025;
        const sy = y + puff.offsetY - smokeAge * 0.05;
        const alpha = (1 - smokeT) * 0.55;
        ctx.fillStyle = `rgba(71, 85, 105, ${alpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, puff.radius * (1 + smokeT * 0.6), 0, Math.PI * 2);
        ctx.fill();
    }

    return true;
}
