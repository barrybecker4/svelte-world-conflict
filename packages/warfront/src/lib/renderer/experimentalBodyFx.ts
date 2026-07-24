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

/** Idle / motion / attack overlays for late-game assault units (detail LOD only). */
export function updateExperimentalBodyFx(
    id: string,
    visual: ExperimentalBodyFxVisual,
    nowSec: number,
    iconMode: boolean,
    attackPulse = 0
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
    const attack = Math.max(0, Math.min(1, attackPulse));
    // Ease-out intensity: strong at fire start, soft landing.
    const attackEase = attack * attack;
    // Throw swing peaks mid-pulse (0 → 1 → 0 over the accent).
    const throwAmt = attack > 0 ? Math.sin((1 - attack) * Math.PI) : 0;

    visual.extras.clear();
    visual.extras.rotation = heading;

    const placeRotated = (lx: number, ly: number): { x: number; y: number } => {
        const c = Math.cos(heading);
        const s = Math.sin(heading);
        return { x: c * lx - s * ly, y: s * lx + c * ly };
    };

    switch (visual.type) {
        case 'plasmaEngine': {
            drawPlasmaEngine(visual, placeRotated, pulse, intensity, attackEase, moving, nowSec, phase, glow);
            break;
        }
        case 'infernalHowitzer': {
            drawInfernalHowitzer(
                visual,
                placeRotated,
                pulse,
                intensity,
                attackEase,
                throwAmt,
                moving,
                nowSec,
                phase,
                glow
            );
            break;
        }
        case 'stormColossus': {
            drawStormColossus(
                visual,
                id,
                placeRotated,
                pulse,
                intensity,
                attackEase,
                moving,
                nowSec,
                phase,
                glow
            );
            break;
        }
        default:
            if (glow) glow.visible = false;
            break;
    }
}

function drawPlasmaEngine(
    visual: ExperimentalBodyFxVisual,
    placeRotated: (lx: number, ly: number) => { x: number; y: number },
    pulse: number,
    intensity: number,
    attackEase: number,
    moving: boolean,
    nowSec: number,
    phase: number,
    glow: Sprite | null
): void {
    const g = visual.extras;
    const core = placeRotated(-2, 0);
    const attackBoost = attackEase * 0.55;
    if (glow) {
        glow.visible = true;
        glow.position.set(core.x, core.y);
        glow.tint = 0x67e8f9;
        glow.alpha = 0.35 + intensity * 0.55 + attackBoost * 0.35;
        glow.scale.set((10 + intensity * 6 + attackEase * 5) / 32);
    }
    g.circle(-2, 0, 2.2 + pulse * 1.2 + attackEase).fill({
        color: 0xffffff,
        alpha: 0.25 + intensity * 0.45 + attackBoost * 0.3
    });
    g.circle(-2, 0, 4.5 + pulse + attackEase * 1.5).fill({
        color: 0xa5f3fc,
        alpha: 0.12 + intensity * 0.2 + attackBoost * 0.15
    });

    // Stabilizer fins — opposite-phase sway vs coolant veins.
    const finAmp = (moving ? 1.6 : 0.7) + attackEase * 1.2;
    const finSwing = Math.sin(nowSec * (moving ? 6 : 2.8) + phase) * finAmp;
    g.rect(-14, -9.5 - finSwing * 0.15, 8, 1.4).fill({ color: 0x67e8f9, alpha: 0.35 + intensity * 0.35 });
    g.rect(-14, 8.1 + finSwing * 0.15, 8, 1.4).fill({ color: 0x67e8f9, alpha: 0.35 + intensity * 0.35 });
    g.poly([-6, -9.2 - finSwing * 0.2, -2, -11.5 - finSwing, 1, -9 + finSwing * 0.1]).fill({
        color: 0xa5f3fc,
        alpha: 0.4 + pulse * 0.25
    });
    g.poly([-6, 9.2 + finSwing * 0.2, -2, 11.5 + finSwing, 1, 9 - finSwing * 0.1]).fill({
        color: 0xa5f3fc,
        alpha: 0.4 + (1 - pulse) * 0.25
    });

    // Focusing rail + iris notches; stretch toward muzzle on attack.
    const railLen = 16 + attackEase * 6;
    const railPulse = 0.35 + intensity * 0.55 + attackEase * 0.4;
    g.rect(4, -1, railLen, 2).fill({ color: 0x67e8f9, alpha: railPulse * 0.7 });
    const tipX = 4 + railLen;
    g.rect(tipX, -2.4 - attackEase * 0.6, 2.2 + attackEase, 4.8 + attackEase * 1.2).fill({
        color: 0xe0f2fe,
        alpha: railPulse
    });
    for (let i = 0; i < 4; i++) {
        const notchPhase = Math.sin(nowSec * (moving ? 8 : 3.5) + phase + i * 0.9);
        const ny = notchPhase * (0.5 + attackEase * 0.8);
        g.rect(6 + i * 3.5, -1.6 + ny, 1.2, 3.2).fill({
            color: 0x67e8f9,
            alpha: 0.45 + intensity * 0.4 + attackEase * 0.25
        });
    }
    g.rect(-12, -5, 20, 1.2).fill({ color: 0x5eead4, alpha: 0.25 + pulse * 0.45 });
    g.rect(-12, 3.8, 20, 1.2).fill({ color: 0x5eead4, alpha: 0.25 + (1 - pulse) * 0.45 });
}

function drawInfernalHowitzer(
    visual: ExperimentalBodyFxVisual,
    placeRotated: (lx: number, ly: number) => { x: number; y: number },
    pulse: number,
    intensity: number,
    attackEase: number,
    throwAmt: number,
    moving: boolean,
    nowSec: number,
    phase: number,
    glow: Sprite | null
): void {
    const g = visual.extras;
    const bob = Math.sin(nowSec * (moving ? 5 : 2.4) + phase) * (moving ? 0.9 : 0.45);
    // Catapult: tip swings up/forward then settles (body-local; -y is "up" on art).
    const throwAngle = -throwAmt * 0.55 + bob * 0.08;
    const throwReach = throwAmt * 3.5;
    const tipX = 10 + Math.cos(throwAngle) * throwReach;
    const tipY = Math.sin(throwAngle) * 7 - bob * 0.6 - throwAmt * 2.5;

    const muzzleWorld = placeRotated(tipX, tipY);
    if (glow) {
        glow.visible = true;
        glow.position.set(muzzleWorld.x, muzzleWorld.y);
        glow.tint = pulse > 0.55 || attackEase > 0.2 ? 0xfff1a8 : 0xff6a2a;
        glow.alpha = 0.3 + intensity * 0.6 + attackEase * 0.35;
        glow.scale.set((12 + intensity * 8 + attackEase * 10) / 32);
    }

    // Fake barrel overlay foreshortened with elevation / throw.
    const hingeX = 2;
    const hingeY = 0;
    const barrelLen = 9 + bob * 0.4 + throwAmt * 1.5;
    const bx = hingeX + Math.cos(throwAngle) * barrelLen;
    const by = hingeY + Math.sin(throwAngle) * barrelLen - bob * 0.3;
    g.moveTo(hingeX, hingeY - 2.2)
        .lineTo(bx, by - 2.4)
        .lineTo(bx + 1.5, by)
        .lineTo(bx, by + 2.4)
        .lineTo(hingeX, hingeY + 2.2)
        .fill({ color: 0x3a2a22, alpha: 0.55 + intensity * 0.25 });
    g.circle(tipX, tipY, 3 + pulse * 1.6 + attackEase * 2).fill({
        color: 0xfff1a8,
        alpha: 0.35 + intensity * 0.4 + attackEase * 0.35
    });
    g.circle(tipX, tipY, 5.5 + pulse + attackEase * 2.5).fill({
        color: 0xff6a2a,
        alpha: 0.15 + intensity * 0.25 + attackEase * 0.2
    });

    const plume = moving ? 3.5 + pulse * 2.5 : 1.5 + pulse * 1.2;
    const plumeBoost = attackEase * 2;
    g.circle(-8, -14.5 - plume * 0.35 - plumeBoost * 0.3, 1.4 + pulse * 0.6).fill({
        color: 0xff8c3b,
        alpha: 0.35 + intensity * 0.4
    });
    g.circle(-2, -15.5 - plume * 0.4 - plumeBoost * 0.35, 1.6 + pulse * 0.7).fill({
        color: 0xff6a2a,
        alpha: 0.3 + intensity * 0.45
    });
    for (let i = 0; i < 4; i++) {
        const flicker = 0.5 + 0.5 * Math.sin(nowSec * (moving ? 9 : 4) + phase + i * 1.1);
        g.rect(-12 + i * 5, 4, 2.4, 2).fill({
            color: 0xff6a2a,
            alpha: 0.2 + flicker * 0.65 * intensity + attackEase * 0.25
        });
    }
}

function drawStormColossus(
    visual: ExperimentalBodyFxVisual,
    id: string,
    placeRotated: (lx: number, ly: number) => { x: number; y: number },
    pulse: number,
    intensity: number,
    attackEase: number,
    moving: boolean,
    nowSec: number,
    phase: number,
    glow: Sprite | null
): void {
    const g = visual.extras;
    const core = placeRotated(0, -2);
    if (glow) {
        glow.visible = true;
        glow.position.set(core.x, core.y);
        glow.tint = 0xa78bfa;
        glow.alpha = 0.28 + intensity * 0.5 + attackEase * 0.35;
        glow.scale.set((11 + intensity * 7 + attackEase * 6) / 32);
    }
    g.circle(0, -2, 2 + pulse + attackEase * 1.2).fill({
        color: 0xffffff,
        alpha: 0.3 + intensity * 0.4 + attackEase * 0.25
    });

    // Insectoid struts under the chassis (4 legs, phase-offset sway).
    const swayAmp = (moving ? 2.4 : 1.1) + attackEase * 0.8;
    const legRate = moving ? 9 : 3.6;
    const legs: Array<{ hx: number; hy: number; side: number; lag: number }> = [
        { hx: -10, hy: 7, side: 1, lag: 0 },
        { hx: -2, hy: 8, side: 1, lag: 1.2 },
        { hx: -10, hy: -7, side: -1, lag: 0.6 },
        { hx: -2, hy: -8, side: -1, lag: 1.8 }
    ];
    for (let i = 0; i < legs.length; i++) {
        const leg = legs[i]!;
        const sway = Math.sin(nowSec * legRate + phase + leg.lag) * swayAmp;
        const plantX = leg.hx - 3 + sway * 0.35;
        const plantY = leg.hy + leg.side * (5.5 + Math.abs(sway) * 0.25);
        const kneeX = leg.hx - 1 + sway * 0.55;
        const kneeY = leg.hy + leg.side * (2.8 + sway * 0.15);
        g.moveTo(leg.hx, leg.hy)
            .lineTo(kneeX, kneeY)
            .lineTo(plantX, plantY)
            .stroke({
                width: 1.6,
                color: 0x4c1d95,
                alpha: 0.55 + intensity * 0.3
            });
        g.moveTo(leg.hx, leg.hy)
            .lineTo(kneeX, kneeY)
            .lineTo(plantX, plantY)
            .stroke({
                width: 0.7,
                color: 0xc4b5fd,
                alpha: 0.35 + intensity * 0.4 + attackEase * 0.2
            });
        g.circle(plantX, plantY, 1.1).fill({ color: 0xa78bfa, alpha: 0.4 + pulse * 0.25 });
    }

    const coilBoost = attackEase * 1.8;
    g.circle(-4.4, -17 - coilBoost * 0.3, 2.2 + pulse * 0.8 + coilBoost * 0.4).fill({
        color: 0xe9d5ff,
        alpha: 0.35 + intensity * 0.45 + attackEase * 0.3
    });
    g.circle(3.6, -17 - coilBoost * 0.3, 2.2 + (1 - pulse) * 0.8 + coilBoost * 0.4).fill({
        color: 0xe9d5ff,
        alpha: 0.35 + intensity * 0.45 + attackEase * 0.3
    });
    const crackleRate = moving || attackEase > 0.05 ? 12 : 5;
    const crackleOn = attackEase > 0.15 || ((hashString(id) + Math.floor(nowSec * crackleRate)) & 3) !== 0;
    if (crackleOn) {
        const wobble =
            (((hashString(id + String(Math.floor(nowSec * 8))) >> 3) & 7) - 3.5) * (0.6 + attackEase * 0.8);
        const crownY = -19.5 + pulse - coilBoost * 0.5;
        g.moveTo(-4.4, -17)
            .lineTo(wobble, crownY)
            .lineTo(3.6, -17)
            .stroke({ width: 1.2 + attackEase, color: 0xc4b5fd, alpha: 0.45 + intensity * 0.4 + attackEase * 0.35 });
        g.moveTo(-4.4, -17)
            .lineTo(wobble * 0.4, -18.5 - coilBoost * 0.3)
            .lineTo(3.6, -17)
            .stroke({ width: 0.6 + attackEase * 0.5, color: 0xffffff, alpha: 0.55 + intensity * 0.35 + attackEase * 0.3 });
    }
    g.circle(0, -21 - coilBoost * 0.4, 1.2 + pulse * 0.8 + coilBoost * 0.5).fill({
        color: 0xe9d5ff,
        alpha: 0.4 + intensity * 0.5 + attackEase * 0.35
    });
}
