import type { Container, Graphics, Sprite } from 'pixi.js';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureState, UnitState } from '#lib/game/entities/gameTypes.js';
import { effectiveStructureMaxHp, effectiveUnitMaxHp } from '#lib/game/research/researchEffects.js';
import { underConstructionAlpha } from '#lib/renderer/helpers/renderHelpers.js';
import { damageTier, type DamageTier } from '#lib/renderer/assets/spriteAssets.js';

export interface OverlayVisual {
    /** Body container (base + accent + damage); receives alpha / rotation. */
    detail: Container;
    damage: Sprite;
    damageMid: Sprite['texture'];
    damageHeavy: Sprite['texture'];
    hpBar: Graphics;
    selection: Graphics;
    extras: Graphics;
}

export type StructureOverlayMode = 'construction' | 'production' | 'shield' | 'none';

interface OverlayDrawCache {
    hpKey: number;
    selected: boolean;
    mode: StructureOverlayMode;
    progressKey: number;
    selectionDrawn: boolean;
}

const overlayCache = new WeakMap<object, OverlayDrawCache>();

function cacheFor(visual: OverlayVisual): OverlayDrawCache {
    let c = overlayCache.get(visual);
    if (!c) {
        c = { hpKey: -1, selected: false, mode: 'none', progressKey: -1, selectionDrawn: false };
        overlayCache.set(visual, c);
    }
    return c;
}

/** Which structure chrome bar/ring to show (pure; used by overlay drawing + tests). */
export function structureOverlayMode(s: StructureState): StructureOverlayMode {
    if (s.buildProgress < 1) return 'construction';
    if (s.production) return 'production';
    const def = STRUCTURE_TYPES[s.type];
    if (s.type === 'shieldGenerator' && def.shieldPoolMax > 0) return 'shield';
    return 'none';
}

function drawHpBar(g: Graphics, ratio: number, radius: number): void {
    const w = Math.max(16, radius * 1.8);
    const clamped = Math.max(0, Math.min(1, ratio));
    const color = clamped > 0.55 ? 0x4ade80 : clamped > 0.25 ? 0xfbbf24 : 0xef4444;
    g.clear();
    g.rect(-w / 2, -radius - 9, w, 3.4).fill({ color: 0x111827, alpha: 0.85 });
    g.rect(-w / 2, -radius - 9, w * clamped, 3.4).fill(color);
}

function applyDamageOverlay(visual: OverlayVisual, hpRatio: number, underConstruction: boolean): void {
    const tier: DamageTier = underConstruction ? 'none' : damageTier(hpRatio);
    if (tier === 'none') {
        visual.damage.visible = false;
        return;
    }
    visual.damage.visible = true;
    visual.damage.texture = tier === 'mid' ? visual.damageMid : visual.damageHeavy;
    // Keep base/accent readable — overlays are scars, not a dark tint.
    visual.damage.alpha = tier === 'mid' ? 0.95 : 1;
}

/** Quantize HP so we do not clear/redraw Graphics every tick for tiny float noise. */
function hpKey(ratio: number): number {
    return Math.round(Math.max(0, Math.min(1, ratio)) * 40);
}

export function updateUnitOverlay(
    visual: OverlayVisual,
    unit: UnitState,
    opts: { selected: boolean; unlocked: readonly string[] }
): void {
    const def = UNIT_TYPES[unit.type];
    const maxHp = effectiveUnitMaxHp(unit.type, opts.unlocked);
    const hpRatio = unit.hp / maxHp;
    const damaged = unit.hp < maxHp;
    applyDamageOverlay(visual, hpRatio, false);
    visual.hpBar.visible = damaged || opts.selected;
    const cache = cacheFor(visual);
    const key = hpKey(hpRatio);
    if (visual.hpBar.visible && cache.hpKey !== key) {
        drawHpBar(visual.hpBar, hpRatio, def.radius);
        cache.hpKey = key;
    }
    visual.selection.visible = opts.selected;
    if (opts.selected && (!cache.selectionDrawn || !cache.selected)) {
        visual.selection.clear();
        visual.selection.circle(0, 0, def.radius + 4).stroke({ width: 1.5, color: 0x86efac, alpha: 0.9 });
        cache.selectionDrawn = true;
    }
    cache.selected = opts.selected;
}

export function updateStructureOverlay(
    visual: OverlayVisual,
    s: StructureState,
    opts: { selected: boolean; unlocked: readonly string[] }
): void {
    const def = STRUCTURE_TYPES[s.type];
    const maxHp = effectiveStructureMaxHp(s.type, opts.unlocked);
    const underConstruction = s.buildProgress < 1;
    const hpRatio = s.hp / maxHp;

    visual.detail.alpha = underConstructionAlpha(s.buildProgress);
    applyDamageOverlay(visual, hpRatio, underConstruction);

    const mode = structureOverlayMode(s);
    const progressKey =
        mode === 'construction'
            ? Math.round(s.buildProgress * 40)
            : mode === 'production' && s.production
              ? Math.round(Math.min(1, s.production.progress) * 40)
              : mode === 'shield'
                ? Math.round(Math.max(0, Math.min(1, s.shieldPool / def.shieldPoolMax)) * 40)
                : 0;

    const cache = cacheFor(visual);
    if (cache.mode !== mode || cache.progressKey !== progressKey) {
        visual.extras.clear();
        if (mode === 'construction') {
            const w = def.radius * 1.6;
            visual.extras
                .rect(-w / 2, def.radius + 6, w, 5)
                .fill(0x1f2937)
                .rect(-w / 2, def.radius + 6, w * s.buildProgress, 5)
                .fill(0xfbbf24)
                .rect(-w / 2, def.radius + 6, w, 5)
                .stroke({ width: 1, color: 0x0b1220 });
        } else if (mode === 'production' && s.production) {
            const w = def.radius * 1.6;
            visual.extras
                .rect(-w / 2, def.radius + 6, w, 4)
                .fill(0x1f2937)
                .rect(-w / 2, def.radius + 6, w * Math.min(1, s.production.progress), 4)
                .fill(0x38bdf8);
        } else if (mode === 'shield') {
            const poolFrac = Math.max(0, Math.min(1, s.shieldPool / def.shieldPoolMax));
            visual.extras
                .circle(0, 0, def.shieldRadius)
                .stroke({ width: 1.5, color: 0x5eead4, alpha: 0.25 + poolFrac * 0.35 });
            const w = def.radius * 1.6;
            visual.extras
                .rect(-w / 2, def.radius + 6, w, 4)
                .fill(0x1f2937)
                .rect(-w / 2, def.radius + 6, w * poolFrac, 4)
                .fill(0x5eead4);
        }
        cache.mode = mode;
        cache.progressKey = progressKey;
    }

    const damaged = s.hp < maxHp && !underConstruction;
    visual.hpBar.visible = damaged || opts.selected;
    const key = hpKey(hpRatio);
    if (visual.hpBar.visible && cache.hpKey !== key) {
        drawHpBar(visual.hpBar, hpRatio, def.radius);
        cache.hpKey = key;
    }

    visual.selection.visible = opts.selected;
    if (opts.selected && (!cache.selectionDrawn || !cache.selected)) {
        visual.selection.clear();
        visual.selection.circle(0, 0, def.radius + 6).stroke({ width: 2, color: 0x86efac, alpha: 0.9 });
        cache.selectionDrawn = true;
    }
    cache.selected = opts.selected;
}
