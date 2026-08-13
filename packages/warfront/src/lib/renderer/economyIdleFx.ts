import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { hashString } from '$lib/renderer/renderHelpers';

/** Mass mote / suction accent — matches desert mine glow family. */
export const MASS_IDLE_TINT = 0x5eead4;
/** Orange reactor core on the power plant sprite. */
export const POWER_CORE_ORANGE = 0xff9a3c;
export const POWER_CORE_HOT = 0xffe08a;

const EXTRACTOR_MOTE_COUNT = 6;

export interface EconomyIdleFxBundle {
    root: Container;
    /** Extractor: redrawn suction ripples. Power plant: unused (cleared). */
    ring: Graphics;
    /** Rising mass motes (extractor) or core glow sprites (power plant). */
    sprites: Sprite[];
}

export interface EconomyIdleFxVisual {
    type: string;
    detail: Container;
    root: { visible: boolean };
    economyIdleFx: EconomyIdleFxBundle | null;
    economyUpgraded: boolean;
    radius: number;
}

function glowSprite(texture: Texture, tint: number, scale: number, x: number, y: number, alpha = 0.4): Sprite {
    const s = new Sprite(texture);
    s.anchor.set(0.5);
    s.blendMode = 'add';
    s.tint = tint;
    s.scale.set(scale);
    s.alpha = alpha;
    s.position.set(x, y);
    return s;
}

/** Working animation for completed extractors / power plants (always on; upgrades add more). */
export function createEconomyIdleFx(
    type: string,
    radius: number,
    glowTexture: Texture
): EconomyIdleFxBundle | null {
    if (type !== 'extractor' && type !== 'powerPlant') return null;

    const root = new Container();
    const ring = new Graphics();
    root.addChild(ring);

    const sprites: Sprite[] = [];
    const r = radius;

    if (type === 'extractor') {
        // Mass motes spiral from the crystal rim up into the drill.
        for (let i = 0; i < EXTRACTOR_MOTE_COUNT; i++) {
            const mote = glowSprite(glowTexture, MASS_IDLE_TINT, (r * 0.28) / 64, 0, 0, 0);
            root.addChild(mote);
            sprites.push(mote);
        }
        // Soft pull highlight at the drill tip.
        const tip = glowSprite(glowTexture, MASS_IDLE_TINT, (r * 0.35) / 64, 0, -r * 0.05, 0.2);
        root.addChild(tip);
        sprites.push(tip);
    } else {
        // Localized orange pulse on the central reactor dome only.
        const halo = glowSprite(glowTexture, POWER_CORE_ORANGE, (r * 0.72) / 64, 0, -r * 0.02, 0.22);
        const core = glowSprite(glowTexture, POWER_CORE_HOT, (r * 0.32) / 64, 0, -r * 0.02, 0.28);
        root.addChild(halo);
        root.addChild(core);
        sprites.push(halo, core);
    }

    return { root, ring, sprites };
}

/** Animate extraction suction / reactor pulse while the structure is visible at detail LOD. */
export function updateEconomyIdleFx(
    id: string,
    visual: EconomyIdleFxVisual,
    nowSec: number,
    iconMode: boolean,
    active = true
): void {
    const fx = visual.economyIdleFx;
    if (!fx) return;

    if (!visual.root.visible || iconMode || !active) {
        fx.root.visible = false;
        return;
    }

    fx.root.visible = true;
    const phase = ((hashString(id) % 1000) / 1000) * Math.PI * 2;
    const boosted = visual.economyUpgraded;

    if (visual.type === 'extractor') {
        updateExtractorIdle(fx, visual.radius, nowSec, phase, boosted);
    } else {
        updatePowerPlantIdle(fx, visual.radius, nowSec, phase, boosted);
    }
}

function updateExtractorIdle(
    fx: EconomyIdleFxBundle,
    radius: number,
    nowSec: number,
    phase: number,
    boosted: boolean
): void {
    const r = radius;
    const speed = boosted ? 1.25 : 1;
    const beat = 0.5 + 0.5 * Math.sin(nowSec * 2.1 * speed + phase);
    const alphaMul = boosted ? 1.35 : 1;

    // Contracting suction rings — mass being drawn inward from the ground.
    fx.ring.clear();
    const ringCount = boosted ? 4 : 3;
    for (let i = 0; i < ringCount; i++) {
        const cycle = (nowSec * 0.85 * speed + phase * 0.15 + i / ringCount) % 1;
        // 1 → 0: ring shrinks toward the drill.
        const t = 1 - cycle;
        const rr = r * (0.35 + 0.7 * t);
        fx.ring.circle(0, r * 0.08, rr).stroke({
            width: boosted ? 1.35 : 1.1,
            color: MASS_IDLE_TINT,
            alpha: (0.08 + 0.14 * beat) * (1 - cycle) * (0.55 + 0.45 * t) * alphaMul
        });
    }

    // Motes rise from rim → drill; last sprite is the tip glow.
    const tip = fx.sprites[fx.sprites.length - 1];
    for (let i = 0; i < EXTRACTOR_MOTE_COUNT; i++) {
        const mote = fx.sprites[i];
        if (!mote) continue;
        const lag = i / EXTRACTOR_MOTE_COUNT;
        const cycle = (nowSec * 0.7 * speed + phase * 0.2 + lag) % 1;
        const ang = phase + i * ((Math.PI * 2) / EXTRACTOR_MOTE_COUNT) + nowSec * 0.35 * speed;
        const startR = r * 0.85;
        const endR = r * 0.12;
        const dist = startR + (endR - startR) * cycle;
        // Ease upward into the drill head as the mote is "extracted".
        const lift = -r * 0.05 * cycle * cycle;
        mote.position.set(Math.cos(ang) * dist, Math.sin(ang) * dist * 0.55 + r * 0.12 + lift);
        const peak = boosted ? 0.62 : 0.45;
        mote.alpha = cycle < 0.12 ? (cycle / 0.12) * peak : cycle > 0.75 ? ((1 - cycle) / 0.25) * peak : peak;
        mote.scale.set(((r * (0.22 + 0.12 * (1 - cycle))) / 64) * (0.85 + 0.15 * beat) * (boosted ? 1.15 : 1));
    }

    if (tip) {
        tip.alpha = (0.12 + 0.18 * beat) * alphaMul;
        tip.scale.set((r * (0.3 + 0.08 * beat) * (boosted ? 1.2 : 1)) / 64);
    }
}

function updatePowerPlantIdle(
    fx: EconomyIdleFxBundle,
    radius: number,
    nowSec: number,
    phase: number,
    boosted: boolean
): void {
    fx.ring.clear();
    const speed = boosted ? 1.35 : 1;
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 2.6 * speed + phase);
    const r = radius;
    const halo = fx.sprites[0];
    const core = fx.sprites[1];
    const alphaMul = boosted ? 1.45 : 1;
    const scaleMul = boosted ? 1.2 : 1;
    if (halo) {
        halo.alpha = (0.14 + 0.2 * pulse) * alphaMul;
        halo.scale.set((r * (0.62 + 0.14 * pulse) * scaleMul) / 64);
    }
    if (core) {
        core.alpha = (0.22 + 0.28 * pulse) * alphaMul;
        core.scale.set((r * (0.28 + 0.08 * pulse) * scaleMul) / 64);
    }
}
