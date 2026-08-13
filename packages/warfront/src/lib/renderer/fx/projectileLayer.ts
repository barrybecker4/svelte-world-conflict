import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { ProjectileState } from '$lib/game/entities/gameTypes';
import { projectileFlightPose } from '$lib/renderer/helpers/renderHelpers';
import { trailTexture } from '$lib/renderer/assets/spriteAssets';
import { isPointVisibleUnderFog } from '$lib/renderer/fx/fogVisibility';
import type { VisionGrid } from '$lib/game/simulation/map/vision';

const TRAIL_MAX = 10;

interface ProjVisual {
    root: Container;
    shadow: Graphics;
    shell: Graphics;
    trail: Graphics;
    trailSprite: Sprite;
    points: { x: number; y: number }[];
    style: ProjectileState['style'];
}

export interface ProjectileFogOpts {
    fogOn: boolean;
    vision: VisionGrid | null;
}

/** Owns projectile sprites so shadow/shell labels stay private to create+render. */
export class ProjectileLayer {
    private readonly sprites = new Map<string, ProjVisual>();
    private trailTex: Texture | null = null;

    constructor(private readonly parent: Container) {}

    private ensureTrailTex(): Texture {
        if (!this.trailTex) this.trailTex = trailTexture();
        return this.trailTex;
    }

    sync(projectiles: readonly ProjectileState[]): void {
        const live = new Set<string>();
        for (const p of projectiles) {
            live.add(p.id);
            if (this.sprites.has(p.id)) continue;
            const root = new Container();
            const shadow = new Graphics();
            const isFireball = p.style === 'fireball';
            if (isFireball) {
                shadow.ellipse(0, 0, 8, 4).fill({ color: 0x000000, alpha: 0.4 });
            } else {
                shadow.ellipse(0, 0, 5, 2.6).fill({ color: 0x000000, alpha: 0.35 });
            }

            const trail = new Graphics();
            const trailSprite = new Sprite(this.ensureTrailTex());
            trailSprite.anchor.set(0, 0.5);
            trailSprite.visible = false;

            const shell = new Graphics();
            if (isFireball) {
                shell.circle(0, 0, 6.5).fill({ color: 0xff6a2a, alpha: 0.85 });
                shell.circle(0, 0, 3.8).fill(0xffc24b);
                shell.circle(0, 0, 1.8).fill(0xfff6c8);
            } else {
                shell.ellipse(0, 0, 5.2, 2.2).fill(0x2b2e33).stroke({ width: 1, color: 0xffc24b });
                shell.ellipse(2.2, 0, 1.6, 1.1).fill(0xffe08a);
            }
            root.addChild(shadow);
            root.addChild(trail);
            root.addChild(trailSprite);
            root.addChild(shell);
            this.parent.addChild(root);
            this.sprites.set(p.id, {
                root,
                shadow,
                shell,
                trail,
                trailSprite,
                points: [],
                style: p.style
            });
        }
        for (const [id, sprite] of this.sprites) {
            if (live.has(id)) continue;
            sprite.root.destroy({ children: true });
            this.sprites.delete(id);
        }
    }

    render(
        projectiles: readonly ProjectileState[],
        t: number,
        iconMode: boolean,
        fog: ProjectileFogOpts = { fogOn: false, vision: null }
    ): void {
        for (const p of projectiles) {
            const visual = this.sprites.get(p.id);
            if (!visual) continue;
            const pose = projectileFlightPose(
                p.startX,
                p.startY,
                p.targetX,
                p.targetY,
                p.ticksElapsed,
                p.ticksTotal,
                t
            );
            const visible = isPointVisibleUnderFog(fog.fogOn, fog.vision, pose.x, pose.y);
            visual.root.visible = visible;
            if (!visible) continue;

            const shellX = pose.x;
            const shellY = pose.y - pose.arcHeight;
            visual.root.position.set(pose.x, pose.y);

            visual.points.push({ x: shellX, y: shellY });
            if (visual.points.length > TRAIL_MAX) visual.points.shift();

            const dx = p.targetX - p.startX;
            const dy = p.targetY - p.startY;
            const ang = Math.atan2(dy, dx);

            visual.shell.position.set(0, -pose.arcHeight);
            visual.shell.rotation = ang;
            const fireballScale = p.style === 'fireball' ? 1.35 : 1;
            visual.shell.scale.set((iconMode ? 2.2 : 1) * fireballScale);
            visual.shell.alpha =
                p.style === 'fireball' ? 0.75 + 0.25 * Math.sin(pose.progress * Math.PI * 4) : 1;
            visual.shadow.alpha = 0.35 * (1 - pose.arcHeight / 180);

            this.drawTrail(visual, pose.x, pose.y, iconMode);
        }
    }

    private drawTrail(visual: ProjVisual, originX: number, originY: number, iconMode: boolean): void {
        const g = visual.trail;
        g.clear();
        const pts = visual.points;
        if (pts.length < 2) {
            visual.trailSprite.visible = false;
            return;
        }

        const isFireball = visual.style === 'fireball';
        const baseWidth = (isFireball ? 5.5 : 2.8) * (iconMode ? 1.6 : 1);

        for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1]!;
            const b = pts[i]!;
            const fade = i / (pts.length - 1);
            const width = baseWidth * (0.35 + fade * 0.65);
            const alpha = (isFireball ? 0.55 : 0.4) * fade;
            g.moveTo(a.x - originX, a.y - originY)
                .lineTo(b.x - originX, b.y - originY)
                .stroke({
                    width,
                    color: isFireball ? 0xff8c3b : 0xffe08a,
                    alpha,
                    cap: 'round'
                });
        }

        const last = pts[pts.length - 1]!;
        const prev = pts[Math.max(0, pts.length - 4)]!;
        const len = Math.hypot(last.x - prev.x, last.y - prev.y);
        if (len > 2) {
            visual.trailSprite.visible = true;
            visual.trailSprite.position.set(last.x - originX, last.y - originY);
            visual.trailSprite.rotation = Math.atan2(last.y - prev.y, last.x - prev.x) + Math.PI;
            visual.trailSprite.width = Math.min(48, len * 1.4);
            visual.trailSprite.height = isFireball ? 14 : 8;
            visual.trailSprite.alpha = isFireball ? 0.55 : 0.4;
            visual.trailSprite.tint = isFireball ? 0xff6a2a : 0xffd27a;
            visual.trailSprite.blendMode = 'add';
        } else {
            visual.trailSprite.visible = false;
        }
    }

    destroy(): void {
        for (const sprite of this.sprites.values()) {
            sprite.root.destroy({ children: true });
        }
        this.sprites.clear();
    }
}
