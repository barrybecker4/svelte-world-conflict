const TANK_IMPACT_DURATION_MS = 600;
const BLOCK_IMPACT_DURATION_MS = 300;
const TANK_SPARK_COUNT = 12;
const BLOCK_DEBRIS_COUNT = 6;

export type ImpactKind = 'tank' | 'block';

export interface ImpactSpawn {
    x: number;
    y: number;
    kind: ImpactKind;
    color: string;
}

interface ImpactParticle {
    angle: number;
    speed: number;
    size: number;
}

export interface ImpactEffect {
    x: number;
    y: number;
    kind: ImpactKind;
    color: string;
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
    kind: ImpactKind,
    color: string,
    now = performance.now()
): ImpactEffect {
    const count = kind === 'tank' ? TANK_SPARK_COUNT : BLOCK_DEBRIS_COUNT;
    const particles: ImpactParticle[] = [];
    for (let i = 0; i < count; i++) {
        const seed = i + x * 0.1 + y * 0.1;
        particles.push({
            angle: (Math.PI * 2 * i) / count + seededRandom(seed) * 0.8,
            speed:
                kind === 'tank'
                    ? 2 + seededRandom(seed + 1) * 4
                    : 1.5 + seededRandom(seed + 1) * 2,
            size:
                kind === 'tank'
                    ? 1.5 + seededRandom(seed + 2) * 2.5
                    : 1 + seededRandom(seed + 2) * 1.5
        });
    }
    return { x, y, kind, color, startedAt: now, particles };
}

export function updateAndDrawImpact(
    ctx: CanvasRenderingContext2D,
    effect: ImpactEffect,
    now: number
): boolean {
    const duration = effect.kind === 'tank' ? TANK_IMPACT_DURATION_MS : BLOCK_IMPACT_DURATION_MS;
    const age = now - effect.startedAt;
    if (age >= duration) return false;

    const t = age / duration;
    const { x, y, kind, particles } = effect;

    if (kind === 'tank') {
        if (age < 150) {
            const flashAlpha = 1 - age / 150;
            const flashRadius = 8 + age * 0.12;
            const gradient = ctx.createRadialGradient(x, y, 0, x, y, flashRadius);
            gradient.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
            gradient.addColorStop(0.4, `rgba(255, 180, 60, ${flashAlpha * 0.8})`);
            gradient.addColorStop(1, 'rgba(255, 100, 20, 0)');
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(x, y, flashRadius, 0, Math.PI * 2);
            ctx.fill();
        }

        const ringT = Math.min(1, age / 300);
        if (ringT < 1) {
            const radius = 3 + ringT * 20;
            const alpha = (1 - ringT) * 0.85;
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
            ctx.lineWidth = Math.max(0.2, 2 - ringT * 1.8);
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.stroke();
        }
    } else {
        if (age < 80) {
            const flashAlpha = (1 - age / 80) * 0.65;
            const flashRadius = 5 + age * 0.07;
            const gradient = ctx.createRadialGradient(x, y, 0, x, y, flashRadius);
            gradient.addColorStop(0, `rgba(220, 200, 160, ${flashAlpha})`);
            gradient.addColorStop(1, 'rgba(150, 120, 80, 0)');
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(x, y, flashRadius, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    for (const particle of particles) {
        const dist = particle.speed * age * 0.065 * (1 - t * 0.35);
        const px = x + Math.cos(particle.angle) * dist;
        const py = y + Math.sin(particle.angle) * dist;
        ctx.globalAlpha = Math.max(0, 1 - t);
        if (kind === 'tank') {
            ctx.fillStyle = '#fef08a';
            ctx.shadowColor = '#facc15';
            ctx.shadowBlur = 4;
        } else {
            ctx.fillStyle = 'rgba(160, 140, 110, 1)';
            ctx.shadowBlur = 0;
        }
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.5, particle.size * (1 - t * 0.6)), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
    }

    return true;
}
