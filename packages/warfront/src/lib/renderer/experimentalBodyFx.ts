import type { Graphics, Sprite } from 'pixi.js';
import { hashString } from '$lib/renderer/renderHelpers';

export interface ExperimentalBodyFxVisual {
    type: string;
    detail: { rotation: number; visible: boolean };
    root: { visible: boolean };
    extras: Graphics;
    bodyGlow: Sprite | null;
    curX: number;
    curY: number;
    prevX: number;
    prevY: number;
}

/** Idle / motion glow overlays for late-game assault units (detail LOD only). */
export function updateExperimentalBodyFx(
    id: string,
    visual: ExperimentalBodyFxVisual,
    nowSec: number,
    iconMode: boolean
): void {
    const glow = visual.bodyGlow;
    if (iconMode || !visual.root.visible || !visual.detail.visible) {
        visual.extras.clear();
        if (glow) glow.visible = false;
        return;
    }

    const heading = visual.detail.rotation;
    const moving = Math.hypot(visual.curX - visual.prevX, visual.curY - visual.prevY) > 0.12;
    const phase = ((hashString(id) % 1000) / 1000) * Math.PI * 2;
    const rate = moving ? 7 : 3.2;
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * rate + phase);
    const intensity = moving ? 0.5 + 0.5 * pulse : 0.28 + 0.4 * pulse;

    visual.extras.clear();
    visual.extras.rotation = heading;

    const placeRotated = (lx: number, ly: number): { x: number; y: number } => {
        const c = Math.cos(heading);
        const s = Math.sin(heading);
        return { x: c * lx - s * ly, y: s * lx + c * ly };
    };

    switch (visual.type) {
        case 'plasmaEngine': {
            const core = placeRotated(-2, 0);
            if (glow) {
                glow.visible = true;
                glow.position.set(core.x, core.y);
                glow.tint = 0x67e8f9;
                glow.alpha = 0.35 + intensity * 0.55;
                glow.scale.set((10 + intensity * 6) / 32);
            }
            visual.extras.circle(-2, 0, 2.2 + pulse * 1.2).fill({ color: 0xffffff, alpha: 0.25 + intensity * 0.45 });
            visual.extras.circle(-2, 0, 4.5 + pulse).fill({ color: 0xa5f3fc, alpha: 0.12 + intensity * 0.2 });
            const railPulse = 0.35 + intensity * 0.55;
            visual.extras.rect(4, -1, 16, 2).fill({ color: 0x67e8f9, alpha: railPulse * 0.7 });
            visual.extras.rect(20, -2.4, 2.2, 4.8).fill({ color: 0xe0f2fe, alpha: railPulse });
            visual.extras.rect(-12, -5, 20, 1.2).fill({ color: 0x5eead4, alpha: 0.25 + pulse * 0.45 });
            visual.extras.rect(-12, 3.8, 20, 1.2).fill({ color: 0x5eead4, alpha: 0.25 + (1 - pulse) * 0.45 });
            break;
        }
        case 'infernalHowitzer': {
            const muzzle = placeRotated(10, 0);
            if (glow) {
                glow.visible = true;
                glow.position.set(muzzle.x, muzzle.y);
                glow.tint = pulse > 0.55 ? 0xfff1a8 : 0xff6a2a;
                glow.alpha = 0.3 + intensity * 0.6;
                glow.scale.set((12 + intensity * 8) / 32);
            }
            visual.extras.circle(10, 0, 3 + pulse * 1.6).fill({ color: 0xfff1a8, alpha: 0.35 + intensity * 0.4 });
            visual.extras.circle(10, 0, 5.5 + pulse).fill({ color: 0xff6a2a, alpha: 0.15 + intensity * 0.25 });
            const plume = moving ? 3.5 + pulse * 2.5 : 1.5 + pulse * 1.2;
            visual.extras.circle(-8, -14.5 - plume * 0.35, 1.4 + pulse * 0.6).fill({
                color: 0xff8c3b,
                alpha: 0.35 + intensity * 0.4
            });
            visual.extras.circle(-2, -15.5 - plume * 0.4, 1.6 + pulse * 0.7).fill({
                color: 0xff6a2a,
                alpha: 0.3 + intensity * 0.45
            });
            for (let i = 0; i < 4; i++) {
                const flicker = 0.5 + 0.5 * Math.sin(nowSec * (moving ? 9 : 4) + phase + i * 1.1);
                visual.extras
                    .rect(-12 + i * 5, 4, 2.4, 2)
                    .fill({ color: 0xff6a2a, alpha: 0.2 + flicker * 0.65 * intensity });
            }
            break;
        }
        case 'stormColossus': {
            const core = placeRotated(0, -2);
            if (glow) {
                glow.visible = true;
                glow.position.set(core.x, core.y);
                glow.tint = 0xa78bfa;
                glow.alpha = 0.28 + intensity * 0.5;
                glow.scale.set((11 + intensity * 7) / 32);
            }
            visual.extras.circle(0, -2, 2 + pulse).fill({ color: 0xffffff, alpha: 0.3 + intensity * 0.4 });
            visual.extras.circle(-4.4, -17, 2.2 + pulse * 0.8).fill({
                color: 0xe9d5ff,
                alpha: 0.35 + intensity * 0.45
            });
            visual.extras.circle(3.6, -17, 2.2 + (1 - pulse) * 0.8).fill({
                color: 0xe9d5ff,
                alpha: 0.35 + intensity * 0.45
            });
            const crackleOn = ((hashString(id) + Math.floor(nowSec * (moving ? 12 : 5))) & 3) !== 0;
            if (crackleOn) {
                const wobble = (((hashString(id + String(Math.floor(nowSec * 8))) >> 3) & 7) - 3.5) * 0.6;
                visual.extras
                    .moveTo(-4.4, -17)
                    .lineTo(wobble, -19.5 + pulse)
                    .lineTo(3.6, -17)
                    .stroke({ width: 1.2, color: 0xc4b5fd, alpha: 0.45 + intensity * 0.4 });
                visual.extras
                    .moveTo(-4.4, -17)
                    .lineTo(wobble * 0.4, -18.5)
                    .lineTo(3.6, -17)
                    .stroke({ width: 0.6, color: 0xffffff, alpha: 0.55 + intensity * 0.35 });
            }
            visual.extras.circle(0, -21, 1.2 + pulse * 0.8).fill({
                color: 0xe9d5ff,
                alpha: 0.4 + intensity * 0.5
            });
            break;
        }
        default:
            if (glow) glow.visible = false;
            break;
    }
}
