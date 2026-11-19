import { Container, MeshRope, Point, Sprite, Texture } from 'pixi.js';
import { legRopeUrl, plasmaRailRopeUrl } from '#lib/renderer/assets/assetManifest.js';
import { isExperimentalUnitType } from '#lib/renderer/core/experimentalUnits.js';
import { phaseOffset } from '#lib/renderer/fx/phaseOffset.js';
import { tex } from '#lib/renderer/assets/spriteAssets.js';

export interface ExperimentalBodyFxVisual {
    type: string;
    detail: Container;
    root: { visible: boolean };
    /** Still used by structure/unit chrome; experimental FX no longer draw into it. */
    extras: { clear: () => void };
    bodyGlow: Sprite | null;
    experimentalFx: ExperimentalFxBundle | null;
    curX: number;
    curY: number;
    prevX: number;
    prevY: number;
}

interface RopeLeg {
    rope: MeshRope;
    points: Point[];
    hipX: number;
    hipY: number;
    side: number;
    lag: number;
}

export interface ExperimentalFxBundle {
    root: Container;
    legs: RopeLeg[];
    rail: { rope: MeshRope; points: Point[] } | null;
    muzzle: Sprite | null;
}

const LEG_SEGMENTS = 8;
const RAIL_SEGMENTS = 10;

/** Build texture-animated FX parented under the unit body (rotates with heading). */
export function createExperimentalFx(type: string, glowTexture: Texture): ExperimentalFxBundle | null {
    if (!isExperimentalUnitType(type)) {
        return null;
    }
    const root = new Container();
    const legs: RopeLeg[] = [];
    let rail: ExperimentalFxBundle['rail'] = null;
    let muzzle: Sprite | null = null;

    if (type === 'stormColossus') {
        const legTex = tex(legRopeUrl());
        const hips = [
            { hx: -10, hy: 9, side: 1, lag: 0 },
            { hx: 2, hy: 10, side: 1, lag: 1.15 },
            { hx: -10, hy: -9, side: -1, lag: 0.55 },
            { hx: 2, hy: -10, side: -1, lag: 1.7 }
        ];
        for (const hip of hips) {
            const points = Array.from({ length: LEG_SEGMENTS }, () => new Point(hip.hx, hip.hy));
            const rope = new MeshRope({ texture: legTex, points });
            rope.tint = 0xb8c4d0;
            rope.alpha = 0.95;
            root.addChild(rope);
            legs.push({ rope, points, hipX: hip.hx, hipY: hip.hy, side: hip.side, lag: hip.lag });
        }
    }

    if (type === 'plasmaEngine') {
        const railTex = tex(plasmaRailRopeUrl());
        const points = Array.from({ length: RAIL_SEGMENTS }, (_, i) => new Point(4 + i * 2.2, 0));
        const rope = new MeshRope({ texture: railTex, points });
        rope.blendMode = 'add';
        rope.alpha = 0.85;
        root.addChild(rope);
        rail = { rope, points };
    }

    if (type === 'infernalHowitzer') {
        muzzle = new Sprite(glowTexture);
        muzzle.anchor.set(0.5);
        muzzle.blendMode = 'add';
        muzzle.tint = 0xff8c3b;
        muzzle.scale.set(0.45);
        muzzle.alpha = 0.55;
        // Long howitzer barrel faces +x; tip near the right rim of the sprite.
        muzzle.position.set(18, 0);
        root.addChild(muzzle);
    }

    return { root, legs, rail, muzzle };
}

/** Idle / move / attack texture animation for experimentals (detail LOD only). */
export function updateExperimentalBodyFx(
    id: string,
    visual: ExperimentalBodyFxVisual,
    nowSec: number,
    iconMode: boolean,
    attackPulse = 0
): void {
    const glow = visual.bodyGlow;
    const fx = visual.experimentalFx;
    if (iconMode || !visual.root.visible || !visual.detail.visible) {
        if (glow) glow.visible = false;
        if (fx) fx.root.visible = false;
        return;
    }
    if (fx) fx.root.visible = true;
    // Do not clear/redraw extras Graphics each frame (Pixi v8 GPU buffer leak).
    const moving = Math.hypot(visual.curX - visual.prevX, visual.curY - visual.prevY) > 0.12;
    const phase = phaseOffset(id);
    const rate = moving ? 7 : 3.2;
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * rate + phase);
    const intensity = moving ? 0.5 + 0.5 * pulse : 0.28 + 0.4 * pulse;
    const attack = Math.max(0, Math.min(1, attackPulse));
    const attackEase = attack * attack;
    const throwAmt = attack > 0 ? Math.sin((1 - attack) * Math.PI) : 0;

    switch (visual.type) {
        case 'plasmaEngine':
            updatePlasma(visual, fx, pulse, intensity, attackEase, moving, nowSec, phase, glow);
            break;
        case 'infernalHowitzer':
            updateInfernal(visual, fx, pulse, intensity, attackEase, throwAmt, moving, nowSec, phase, glow);
            break;
        case 'stormColossus':
            updateStorm(visual, fx, pulse, intensity, attackEase, moving, nowSec, phase, glow);
            break;
        default:
            if (glow) glow.visible = false;
            break;
    }
}

function updatePlasma(
    visual: ExperimentalBodyFxVisual,
    fx: ExperimentalFxBundle | null,
    pulse: number,
    intensity: number,
    attackEase: number,
    moving: boolean,
    nowSec: number,
    phase: number,
    glow: Sprite | null
): void {
    if (glow) {
        glow.visible = true;
        // Local to detail — body rotation carries glow with the hull.
        glow.position.set(-2, 0);
        glow.tint = 0x67e8f9;
        glow.alpha = 0.35 + intensity * 0.55 + attackEase * 0.35;
        glow.scale.set((10 + intensity * 6 + attackEase * 5) / 32);
    }
    const rail = fx?.rail;
    if (!rail) return;
    const wave = moving ? 10 : 4;
    const reach = 18 + attackEase * 8;
    for (let i = 0; i < rail.points.length; i++) {
        const t = i / (rail.points.length - 1);
        const x = 4 + t * reach;
        const y = Math.sin(nowSec * wave + phase + t * 4) * (0.6 + attackEase * 1.2) * (0.4 + t);
        rail.points[i]!.set(x, y);
    }
    rail.rope.alpha = 0.55 + intensity * 0.35 + attackEase * 0.25;
}

function updateInfernal(
    visual: ExperimentalBodyFxVisual,
    fx: ExperimentalFxBundle | null,
    pulse: number,
    intensity: number,
    attackEase: number,
    throwAmt: number,
    moving: boolean,
    nowSec: number,
    phase: number,
    glow: Sprite | null
): void {
    const bob = Math.sin(nowSec * (moving ? 5 : 2.4) + phase) * (moving ? 0.6 : 0.3);
    const tipX = 18 + throwAmt * 2;
    const tipY = 0 - bob * 0.35 - throwAmt * 1.5;
    if (fx?.muzzle) {
        fx.muzzle.visible = true;
        fx.muzzle.position.set(tipX, tipY);
        fx.muzzle.tint = pulse > 0.55 || attackEase > 0.2 ? 0xfff1a8 : 0xff6a2a;
        fx.muzzle.alpha = 0.35 + intensity * 0.45 + attackEase * 0.35;
        fx.muzzle.scale.set((0.35 + intensity * 0.2 + attackEase * 0.35) * (12 / 32) * 8);
    }
    if (glow) {
        glow.visible = true;
        glow.position.set(tipX, tipY);
        glow.tint = 0xff8c3b;
        glow.alpha = 0.25 + intensity * 0.4 + attackEase * 0.3;
        glow.scale.set((11 + intensity * 6 + attackEase * 8) / 32);
    }
}

function updateStorm(
    visual: ExperimentalBodyFxVisual,
    fx: ExperimentalFxBundle | null,
    pulse: number,
    intensity: number,
    attackEase: number,
    moving: boolean,
    nowSec: number,
    phase: number,
    glow: Sprite | null
): void {
    if (glow) {
        glow.visible = true;
        glow.position.set(0, -2);
        glow.tint = 0xa78bfa;
        glow.alpha = 0.28 + intensity * 0.5 + attackEase * 0.35;
        glow.scale.set((11 + intensity * 7 + attackEase * 6) / 32);
    }
    if (!fx) return;
    const swayAmp = (moving ? 3.2 : 1.4) + attackEase * 1.0;
    const legRate = moving ? 9 : 3.6;
    for (const leg of fx.legs) {
        const sway = Math.sin(nowSec * legRate + phase + leg.lag) * swayAmp;
        const lift = Math.max(0, Math.sin(nowSec * legRate + phase + leg.lag)) * (moving ? 2.2 : 0.6);
        const plantX = leg.hipX - 4 + sway * 0.55;
        const plantY = leg.hipY + leg.side * (7 + Math.abs(sway) * 0.2) ;
        const kneeX = leg.hipX - 1.5 + sway * 0.7;
        const kneeY = leg.hipY + leg.side * (3.2 + sway * 0.12) - lift * 0.35;
        for (let i = 0; i < leg.points.length; i++) {
            const t = i / (leg.points.length - 1);
            // Quadratic-ish bezier through hip → knee → plant
            const omt = 1 - t;
            const x = omt * omt * leg.hipX + 2 * omt * t * kneeX + t * t * plantX;
            const y = omt * omt * leg.hipY + 2 * omt * t * kneeY + t * t * plantY;
            leg.points[i]!.set(x, y);
        }
        leg.rope.alpha = 0.85 + intensity * 0.1;
    }
}
