import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { ExplosionEvent, TracerEvent, WarfrontState } from '$lib/game/entities/gameTypes';
import { isPointVisible, type VisionGrid } from '$lib/game/simulation/map/vision';
import { areAllied } from '$lib/game/teams/teams';
import {
    collectBuildBeamLinks,
    explosionVisual,
    hashString,
    lightningBoltPoints
} from '$lib/renderer/renderHelpers';
import { explosionFrames } from '$lib/renderer/spriteAssets';

export type ResolvePos = (id: string, x: number, y: number) => { x: number; y: number };

export interface CombatFxFogOpts {
    fogOn: boolean;
    vision: VisionGrid | null;
    localSlot: number | null;
}

export interface DrawBuildBeamsOpts extends CombatFxFogOpts {
    t: number;
    iconMode: boolean;
    nowSec: number;
    resolvePos: ResolvePos;
}

export function drawBuildBeams(g: Graphics, state: WarfrontState, opts: DrawBuildBeamsOpts): void {
    const { iconMode, fogOn, vision, localSlot, nowSec, resolvePos } = opts;
    for (const link of collectBuildBeamLinks(state)) {
        const from = resolvePos(link.unitId, link.fromX, link.fromY);
        const to = resolvePos(link.structureId, link.toX, link.toY);

        if (fogOn && vision) {
            const unit = state.units[link.unitId]!;
            const target = state.structures[link.structureId]!;
            const localOwns =
                localSlot !== null &&
                (areAllied(state, unit.owner, localSlot) || areAllied(state, target.owner, localSlot));
            if (
                !localOwns &&
                !isPointVisible(vision, from.x, from.y) &&
                !isPointVisible(vision, to.x, to.y)
            ) {
                continue;
            }
        }

        const phase = ((hashString(link.unitId) % 1000) / 1000) * Math.PI * 2;
        const pulse = 0.55 + 0.45 * Math.sin(nowSec * 7 + phase);
        const width = iconMode ? 3.2 : 1.8;
        g.moveTo(from.x, from.y)
            .lineTo(to.x, to.y)
            .stroke({ width: width + 1.4, color: 0xf59e0b, alpha: 0.22 + pulse * 0.2 });
        g.moveTo(from.x, from.y)
            .lineTo(to.x, to.y)
            .stroke({ width, color: 0xfde68a, alpha: 0.45 + pulse * 0.4 });
        g.circle(from.x, from.y, iconMode ? 4 : 2.5).fill({
            color: 0xfbbf24,
            alpha: 0.5 + pulse * 0.35
        });
        g.circle(to.x, to.y, iconMode ? 5 : 3).fill({
            color: 0xfde68a,
            alpha: 0.4 + pulse * 0.35
        });
    }
}

export interface DrawTracersOpts extends CombatFxFogOpts {
    iconMode: boolean;
}

export function drawTracers(g: Graphics, tracers: readonly TracerEvent[], opts: DrawTracersOpts): void {
    const { iconMode, fogOn, vision } = opts;
    for (const tracer of tracers) {
        if (fogOn && vision) {
            if (
                !isPointVisible(vision, tracer.fromX, tracer.fromY) &&
                !isPointVisible(vision, tracer.toX, tracer.toY)
            ) {
                continue;
            }
        }
        const fade = 0.45 * Math.min(2, tracer.ticksRemaining);

        if (tracer.style === 'laser') {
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
            continue;
        }

        if (tracer.style === 'lightning') {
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
            continue;
        }

        if (tracer.style !== 'kinetic') {
            throw new Error(`drawTracers: unknown tracer style ${String(tracer.style)}`);
        }

        const muzzleR = iconMode ? 5 : 3;
        const dx = tracer.toX - tracer.fromX;
        const dy = tracer.toY - tracer.fromY;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        // Bright bolt seated on the muzzle (slightly forward), not floating far past the tip.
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
}

/**
 * Soften concurrent blasts so additive blooms don't white-out the battlefield.
 * 1–2 explosions stay punchy; dense barrages taper toward ~0.35.
 */
export function explosionStackMul(count: number): number {
    if (count <= 1) return 1;
    return Math.max(0.35, 1 / Math.sqrt(count * 0.55));
}

/** Soft bloom sprites for live explosions; sprite frames drawn by ExplosionSpritePool. */
export class ExplosionGlowPool {
    private readonly glows = new Map<string, Sprite>();

    constructor(
        private readonly layer: Container,
        private readonly glowTexture: Texture
    ) {}

    sync(explosions: readonly ExplosionEvent[]): void {
        const live = new Set<string>();
        const stackMul = explosionStackMul(explosions.length);
        for (const explosion of explosions) {
            live.add(explosion.id);
            const { life, radius, fade } = explosionVisual(explosion.size, explosion.ticksRemaining);
            let glow = this.glows.get(explosion.id);
            if (!glow) {
                glow = new Sprite(this.glowTexture);
                glow.anchor.set(0.5);
                glow.blendMode = 'add';
                this.layer.addChild(glow);
                this.glows.set(explosion.id, glow);
            }
            glow.position.set(explosion.x, explosion.y);
            // Brief birth flash, then a tighter warm bloom (additive stacks harshly).
            const flash = life < 0.18 ? 1.15 : life < 0.45 ? 0.95 : 0.75;
            glow.scale.set((radius * 2.15 * flash) / 32);
            glow.tint = life < 0.15 ? 0xfff1c8 : life < 0.4 ? 0xffe08a : life < 0.7 ? 0xff8c3b : 0xff4a1a;
            const lifeAlpha = life < 0.2 ? 0.55 : life < 0.5 ? 0.4 : 0.22;
            glow.alpha = fade * lifeAlpha * stackMul;
        }
        for (const [id, glow] of this.glows) {
            if (live.has(id)) continue;
            glow.destroy();
            this.glows.delete(id);
        }
    }

    clear(): void {
        for (const glow of this.glows.values()) glow.destroy();
        this.glows.clear();
    }
}

/** Asymmetric authored explosion spritesheets, driven by sim life. */
export class ExplosionSpritePool {
    private readonly sprites = new Map<string, Sprite>();

    constructor(private readonly layer: Container) {}

    sync(explosions: readonly ExplosionEvent[]): void {
        const live = new Set<string>();
        const stackMul = explosionStackMul(explosions.length);
        for (const explosion of explosions) {
            live.add(explosion.id);
            const { life, radius, fade } = explosionVisual(explosion.size, explosion.ticksRemaining);
            const frames = explosionFrames(explosion.size);
            const frameIndex = Math.min(frames.length - 1, Math.floor(life * frames.length));
            let sprite = this.sprites.get(explosion.id);
            if (!sprite) {
                sprite = new Sprite(frames[frameIndex]!);
                sprite.anchor.set(0.5);
                sprite.rotation = ((hashString(explosion.id) % 628) / 100) * 0.35;
                this.layer.addChild(sprite);
                this.sprites.set(explosion.id, sprite);
            } else {
                sprite.texture = frames[frameIndex]!;
            }
            sprite.position.set(explosion.x, explosion.y);
            const frameW = frames[0]!.width;
            sprite.scale.set((radius * 2.35) / frameW);
            // Keep sprites translucent so overlapping blasts don't paint over units.
            sprite.alpha = Math.min(0.72, fade * (life < 0.15 ? 0.85 : 0.7) * stackMul);
        }
        for (const [id, sprite] of this.sprites) {
            if (live.has(id)) continue;
            sprite.destroy();
            this.sprites.delete(id);
        }
    }

    clear(): void {
        for (const sprite of this.sprites.values()) sprite.destroy();
        this.sprites.clear();
    }
}
