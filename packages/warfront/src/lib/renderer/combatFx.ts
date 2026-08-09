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
        g.circle(tracer.fromX, tracer.fromY, muzzleR).fill({ color: 0xff8c3b, alpha: fade });
        g.circle(tracer.fromX, tracer.fromY, muzzleR * 0.45).fill({
            color: 0xfff6c8,
            alpha: Math.min(1, fade * 1.8)
        });
        g.moveTo(tracer.fromX, tracer.fromY)
            .lineTo(tracer.toX, tracer.toY)
            .stroke({ width: iconMode ? 3 : 1.5, color: 0xffe08a, alpha: fade });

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

/** Soft bloom sprites for live explosions; rings are drawn separately onto fx Graphics. */
export class ExplosionGlowPool {
    private readonly glows = new Map<string, Sprite>();

    constructor(
        private readonly layer: Container,
        private readonly glowTexture: Texture
    ) {}

    sync(explosions: readonly ExplosionEvent[]): void {
        const live = new Set<string>();
        for (const explosion of explosions) {
            live.add(explosion.id);
            const { life, radius, fade } = explosionVisual(explosion.size, explosion.ticksRemaining);
            let glow = this.glows.get(explosion.id);
            if (!glow) {
                glow = new Sprite(this.glowTexture);
                glow.anchor.set(0.5);
                this.layer.addChild(glow);
                this.glows.set(explosion.id, glow);
            }
            glow.position.set(explosion.x, explosion.y);
            // Flash hard at birth, then settle into a wider warm bloom.
            const flash = life < 0.18 ? 1.35 : life < 0.45 ? 1.05 : 0.85;
            glow.scale.set((radius * 2.8 * flash) / 32);
            glow.tint = life < 0.15 ? 0xffffff : life < 0.4 ? 0xffe08a : life < 0.7 ? 0xff8c3b : 0xff4a1a;
            glow.alpha = fade * (life < 0.2 ? 1 : life < 0.5 ? 0.75 : 0.4);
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

/** Always draw explosions — even when fog would hide the blast that ended the match. */
export function drawExplosionRings(g: Graphics, explosions: readonly ExplosionEvent[]): void {
    for (const explosion of explosions) {
        const { life, radius, fade } = explosionVisual(explosion.size, explosion.ticksRemaining);
        const seed = hashString(explosion.id);

        // Expanding shockwave ahead of the fireball.
        const shockR = radius * (1.15 + life * 0.55);
        g.circle(explosion.x, explosion.y, shockR).stroke({
            width: (2.8 + (1 - life) * 2) * fade,
            color: 0xffd27a,
            alpha: 0.5 * fade * (1 - life * 0.35)
        });

        // Outer fire + bright core.
        g.circle(explosion.x, explosion.y, radius).fill({ color: 0xff6a2a, alpha: 0.5 * fade });
        g.circle(explosion.x, explosion.y, radius * 0.55).fill({ color: 0xffc14d, alpha: 0.7 * fade });
        g.circle(explosion.x, explosion.y, radius * 0.22).fill({
            color: 0xfff6c8,
            alpha: Math.min(1, fade * (life < 0.25 ? 1.15 : 0.85))
        });

        // Debris spikes — strongest early, then taper.
        const spikeFade = fade * Math.max(0, 1 - life * 1.15);
        if (spikeFade > 0.05) {
            const spikeCount = explosion.size === 'large' ? 10 : explosion.size === 'medium' ? 8 : 7;
            const spin = ((seed % 360) * Math.PI) / 180;
            for (let i = 0; i < spikeCount; i++) {
                const a = spin + (i / spikeCount) * Math.PI * 2;
                const len = radius * (i % 2 === 0 ? 1.35 : 0.95) * (0.85 + life * 0.4);
                const inner = radius * 0.2;
                g.moveTo(explosion.x + Math.cos(a) * inner, explosion.y + Math.sin(a) * inner)
                    .lineTo(explosion.x + Math.cos(a) * len, explosion.y + Math.sin(a) * len)
                    .stroke({
                        width: explosion.size === 'large' ? 2.6 : 2,
                        color: i % 2 === 0 ? 0xffb347 : 0xffe08a,
                        alpha: spikeFade * (i % 2 === 0 ? 0.85 : 0.55)
                    });
            }
        }

        // Soft smoke puffs drifting outward after the flash.
        if (life > 0.2) {
            const smokeFade = fade * Math.min(1, (life - 0.2) / 0.5) * 0.55;
            const puffCount = explosion.size === 'large' ? 5 : 4;
            for (let i = 0; i < puffCount; i++) {
                const a = (((seed + i * 97) % 360) * Math.PI) / 180;
                const dist = radius * (0.55 + ((seed + i * 41) % 40) / 100 + life * 0.35);
                const pr = radius * (0.22 + ((seed + i * 13) % 20) / 100);
                g.circle(
                    explosion.x + Math.cos(a) * dist,
                    explosion.y + Math.sin(a) * dist,
                    pr
                ).fill({ color: 0x3a2e24, alpha: smokeFade });
            }
        }
    }
}
