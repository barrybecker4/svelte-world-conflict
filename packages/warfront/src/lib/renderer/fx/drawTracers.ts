import type { Graphics } from 'pixi.js';
import type { TracerEvent } from '#lib/game/entities/gameTypes.js';
import { hashString, lightningBoltPoints } from '#lib/renderer/helpers/renderHelpers.js';
import { isSegmentVisibleUnderFog } from '#lib/renderer/fx/fogVisibility.js';
import type { VisionGrid } from '#lib/game/simulation/map/vision.js';

export interface DrawTracersOpts {
    iconMode: boolean;
    fogOn: boolean;
    vision: VisionGrid | null;
}

function drawLaserTracer(g: Graphics, tracer: TracerEvent, iconMode: boolean, fade: number): void {
    const muzzleR = iconMode ? 6 : 4;
    g.circle(tracer.fromX, tracer.fromY, muzzleR).fill({ color: 0x67e8f9, alpha: fade });
    g.circle(tracer.fromX, tracer.fromY, muzzleR * 0.4).fill({
        color: 0xffffff,
        alpha: Math.min(1, fade * 1.6)
    });
    g.moveTo(tracer.fromX, tracer.fromY)
        .lineTo(tracer.toX, tracer.toY)
        .stroke({ width: iconMode ? 5 : 3.2, color: 0x22d3ee, alpha: fade * 0.45 });
    g.moveTo(tracer.fromX, tracer.fromY)
        .lineTo(tracer.toX, tracer.toY)
        .stroke({ width: iconMode ? 2 : 1.2, color: 0xffffff, alpha: Math.min(1, fade * 1.4) });
    const hitR = iconMode ? 12 : 8;
    g.circle(tracer.toX, tracer.toY, hitR).fill({ color: 0xa5f3fc, alpha: 0.5 * fade });
    g.circle(tracer.toX, tracer.toY, hitR * 0.35).fill({ color: 0xffffff, alpha: 0.9 * fade });
}

function drawLightningTracer(g: Graphics, tracer: TracerEvent, iconMode: boolean, fade: number): void {
    const seed = hashString(tracer.id);
    const dx = tracer.toX - tracer.fromX;
    const dy = tracer.toY - tracer.fromY;
    const points = lightningBoltPoints(
        tracer.fromX,
        tracer.fromY,
        tracer.toX,
        tracer.toY,
        seed,
        iconMode ? 8 : 5
    );
    for (let i = 0; i < points.length - 1; i++) {
        const a = points[i]!;
        const b = points[i + 1]!;
        g.moveTo(a.x, a.y)
            .lineTo(b.x, b.y)
            .stroke({ width: iconMode ? 4 : 2.4, color: 0xa78bfa, alpha: fade * 0.7 });
        g.moveTo(a.x, a.y)
            .lineTo(b.x, b.y)
            .stroke({ width: iconMode ? 1.8 : 1.1, color: 0xffffff, alpha: Math.min(1, fade * 1.5) });
    }
    const mid = points[Math.floor(points.length / 2)]!;
    const forkLen = iconMode ? 22 : 14;
    const forkAngle = ((seed % 60) - 30) * (Math.PI / 180);
    const baseAngle = Math.atan2(dy, dx);
    g.moveTo(mid.x, mid.y)
        .lineTo(
            mid.x + Math.cos(baseAngle + forkAngle) * forkLen,
            mid.y + Math.sin(baseAngle + forkAngle) * forkLen
        )
        .stroke({ width: iconMode ? 2.2 : 1.3, color: 0xc4b5fd, alpha: fade });
    g.circle(tracer.fromX, tracer.fromY, iconMode ? 6 : 4).fill({ color: 0xe9d5ff, alpha: fade });
    g.circle(tracer.toX, tracer.toY, iconMode ? 10 : 7).fill({ color: 0xa78bfa, alpha: 0.55 * fade });
    g.circle(tracer.toX, tracer.toY, iconMode ? 4 : 2.5).fill({ color: 0xffffff, alpha: 0.9 * fade });
}

function drawKineticTracer(g: Graphics, tracer: TracerEvent, iconMode: boolean, fade: number): void {
    const muzzleR = iconMode ? 5 : 3;
    const dx = tracer.toX - tracer.fromX;
    const dy = tracer.toY - tracer.fromY;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const boltLen = iconMode ? 10 : 6;
    const boltBack = iconMode ? 2 : 1.2;
    const boltW = iconMode ? 4.2 : 2.8;
    const bx0 = tracer.fromX - ux * boltBack;
    const by0 = tracer.fromY - uy * boltBack;
    const bx1 = tracer.fromX + ux * boltLen;
    const by1 = tracer.fromY + uy * boltLen;
    g.moveTo(bx0 - uy * boltW, by0 + ux * boltW)
        .lineTo(bx1 - uy * boltW * 0.35, by1 + ux * boltW * 0.35)
        .lineTo(bx1 + uy * boltW * 0.35, by1 - ux * boltW * 0.35)
        .lineTo(bx0 + uy * boltW, by0 - ux * boltW)
        .fill({ color: 0xffc24b, alpha: Math.min(1, fade * 1.4) });
    g.circle(tracer.fromX + ux * boltLen * 0.55, tracer.fromY + uy * boltLen * 0.55, muzzleR * 0.55).fill({
        color: 0xfff6c8,
        alpha: Math.min(1, fade * 1.6)
    });
    g.moveTo(tracer.fromX, tracer.fromY)
        .lineTo(tracer.toX, tracer.toY)
        .stroke({ width: iconMode ? 2.2 : 1.2, color: 0xffe08a, alpha: fade * 0.75 });

    const hitFade = Math.min(1, 0.55 * tracer.ticksRemaining);
    const hitR = iconMode ? 14 : 9;
    const spikeCount = 6;
    for (let i = 0; i < spikeCount; i++) {
        const a = (i / spikeCount) * Math.PI * 2 + 0.2;
        const inner = hitR * 0.25;
        const outer = hitR * (i % 2 === 0 ? 1 : 0.65);
        const ax = tracer.toX + Math.cos(a) * inner;
        const ay = tracer.toY + Math.sin(a) * inner;
        const bx = tracer.toX + Math.cos(a) * outer;
        const by = tracer.toY + Math.sin(a) * outer;
        g.moveTo(ax, ay)
            .lineTo(bx, by)
            .stroke({ width: iconMode ? 2.4 : 1.6, color: 0xffb347, alpha: hitFade });
    }
    g.circle(tracer.toX, tracer.toY, hitR * 0.35).fill({
        color: 0xff6a2a,
        alpha: 0.55 * tracer.ticksRemaining
    });
    g.circle(tracer.toX, tracer.toY, hitR * 0.18).fill({
        color: 0xfff1a8,
        alpha: 0.85 * tracer.ticksRemaining
    });
}

export function drawTracers(g: Graphics, tracers: readonly TracerEvent[], opts: DrawTracersOpts): void {
    const { iconMode, fogOn, vision } = opts;
    for (const tracer of tracers) {
        if (
            !isSegmentVisibleUnderFog(
                fogOn,
                vision,
                tracer.fromX,
                tracer.fromY,
                tracer.toX,
                tracer.toY
            )
        ) {
            continue;
        }
        const fade = 0.45 * Math.min(2, tracer.ticksRemaining);
        if (tracer.style === 'laser') {
            drawLaserTracer(g, tracer, iconMode, fade);
            continue;
        }
        if (tracer.style === 'lightning') {
            drawLightningTracer(g, tracer, iconMode, fade);
            continue;
        }
        if (tracer.style !== 'kinetic') {
            throw new Error(`drawTracers: unknown tracer style ${String(tracer.style)}`);
        }
        drawKineticTracer(g, tracer, iconMode, fade);
    }
}
