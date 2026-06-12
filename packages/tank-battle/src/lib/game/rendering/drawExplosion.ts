const EXPLOSION_DURATION_MS = 1800;
const PARTICLE_COUNT = 32;
const SMOKE_COUNT = 8;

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

export function createExplosion(x: number, y: number, color: string, now = performance.now()): ExplosionEffect {
    const particles: Particle[] = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const seed = i + x * 0.1 + y * 0.1;
        particles.push({
            angle: (Math.PI * 2 * i) / PARTICLE_COUNT + seededRandom(seed) * 0.5,
            speed: 3 + seededRandom(seed + 1) * 5,
            size: 2.5 + seededRandom(seed + 2) * 4,
            isSpark: seededRandom(seed + 3) > 0.5
        });
    }

    const smoke: SmokePuff[] = [];
    for (let i = 0; i < SMOKE_COUNT; i++) {
        const seed = i * 7 + x + y;
        smoke.push({
            offsetX: (seededRandom(seed) - 0.5) * 16,
            offsetY: (seededRandom(seed + 1) - 0.5) * 12,
            radius: 8 + seededRandom(seed + 2) * 12
        });
    }

    return { x, y, color, startedAt: now, particles, smoke };
}

export function getExplosionShakeOffset(explosions: ExplosionEffect[], now: number): { x: number; y: number } {
    for (const effect of explosions) {
        const age = now - effect.startedAt;
        if (age < 250) {
            const intensity = 1 - age / 250;
            return {
                x: (Math.random() - 0.5) * 6 * intensity,
                y: (Math.random() - 0.5) * 6 * intensity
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
    if (age >= EXPLOSION_DURATION_MS) return false;

    const t = age / EXPLOSION_DURATION_MS;
    const { x, y, color, particles, smoke } = effect;

    if (age < 120) {
        const flashAlpha = 1 - age / 120;
        const flashRadius = 14 + age * 1.2;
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
        ctx.arc(x, y, 10 * (1 - t * 0.6), 0, Math.PI * 2);
        ctx.fill();
    }

    const ringColors = ['rgba(34, 211, 238, ', 'rgba(249, 115, 22, ', 'rgba(254, 240, 138, '];
    for (let i = 0; i < ringColors.length; i++) {
        const ringT = Math.max(0, Math.min(1, (age - i * 50) / 600));
        if (ringT <= 0 || ringT >= 1) continue;
        const radius = 10 + ringT * 55;
        const alpha = (1 - ringT) * 0.85;
        ctx.strokeStyle = `${ringColors[i]}${alpha})`;
        ctx.lineWidth = 3 - ringT * 1.5;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.stroke();
    }

    for (const particle of particles) {
        const dist = particle.speed * age * 0.07 * (1 - t * 0.4);
        const px = x + Math.cos(particle.angle) * dist;
        const py = y + Math.sin(particle.angle) * dist;
        const alpha = 1 - t;
        ctx.globalAlpha = alpha;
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
        const smokeT = smokeAge / (EXPLOSION_DURATION_MS - 80);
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
