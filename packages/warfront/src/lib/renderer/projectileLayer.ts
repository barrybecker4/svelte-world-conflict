import { Container, Graphics } from 'pixi.js';
import type { ProjectileState } from '$lib/game/entities/gameTypes';
import { projectileFlightPose } from '$lib/renderer/renderHelpers';

/** Owns projectile sprites so shadow/shell labels stay private to create+render. */
export class ProjectileLayer {
    private readonly sprites = new Map<string, Container>();

    constructor(private readonly parent: Container) {}

    sync(projectiles: readonly ProjectileState[]): void {
        const live = new Set<string>();
        for (const p of projectiles) {
            live.add(p.id);
            if (this.sprites.has(p.id)) continue;
            const c = new Container();
            const shadow = new Graphics();
            const isFireball = p.style === 'fireball';
            if (isFireball) {
                shadow.ellipse(0, 0, 8, 4).fill({ color: 0x000000, alpha: 0.4 });
            } else {
                shadow.ellipse(0, 0, 5, 2.6).fill({ color: 0x000000, alpha: 0.35 });
            }
            shadow.label = 'shadow';
            const shell = new Graphics();
            if (isFireball) {
                shell.circle(0, 0, 6.5).fill({ color: 0xff6a2a, alpha: 0.85 });
                shell.circle(0, 0, 3.8).fill(0xffc24b);
                shell.circle(0, 0, 1.8).fill(0xfff6c8);
            } else {
                shell.circle(0, 0, 3.4).fill(0x2b2e33).stroke({ width: 1, color: 0xffc24b });
            }
            shell.label = 'shell';
            c.addChild(shadow);
            c.addChild(shell);
            this.parent.addChild(c);
            this.sprites.set(p.id, c);
        }
        for (const [id, sprite] of this.sprites) {
            if (live.has(id)) continue;
            sprite.destroy({ children: true });
            this.sprites.delete(id);
        }
    }

    render(projectiles: readonly ProjectileState[], t: number, iconMode: boolean): void {
        for (const p of projectiles) {
            const sprite = this.sprites.get(p.id);
            if (!sprite) continue;
            const pose = projectileFlightPose(
                p.startX,
                p.startY,
                p.targetX,
                p.targetY,
                p.ticksElapsed,
                p.ticksTotal,
                t
            );
            sprite.position.set(pose.x, pose.y);
            const shadow = sprite.getChildByLabel('shadow');
            const shell = sprite.getChildByLabel('shell');
            const fireballScale = p.style === 'fireball' ? 1.35 : 1;
            if (shell) {
                shell.position.set(0, -pose.arcHeight);
                shell.scale.set((iconMode ? 2.2 : 1) * fireballScale);
                shell.alpha = p.style === 'fireball' ? 0.75 + 0.25 * Math.sin(pose.progress * Math.PI * 4) : 1;
            }
            if (shadow) shadow.alpha = 0.35 * (1 - pose.arcHeight / 180);
        }
    }

    destroy(): void {
        for (const sprite of this.sprites.values()) {
            sprite.destroy({ children: true });
        }
        this.sprites.clear();
    }
}
