import type { Container, Graphics, Sprite } from 'pixi.js';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import type { StructureState, UnitState } from '$lib/game/entities/gameTypes';
import { effectiveStructureMaxHp, effectiveUnitMaxHp } from '$lib/game/research/researchEffects';
import { underConstructionAlpha } from '$lib/renderer/helpers/renderHelpers';
import { damageTier, type DamageTier } from '$lib/renderer/assets/spriteAssets';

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
    if (visual.hpBar.visible) {
        drawHpBar(visual.hpBar, hpRatio, def.radius);
    }
    visual.selection.visible = opts.selected;
    if (opts.selected) {
        visual.selection.clear();
        visual.selection.circle(0, 0, def.radius + 4).stroke({ width: 1.5, color: 0x86efac, alpha: 0.9 });
    }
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

    visual.extras.clear();
    const mode = structureOverlayMode(s);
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

    const damaged = s.hp < maxHp && !underConstruction;
    visual.hpBar.visible = damaged || opts.selected;
    if (visual.hpBar.visible) {
        drawHpBar(visual.hpBar, hpRatio, def.radius);
    }

    visual.selection.visible = opts.selected;
    if (opts.selected) {
        visual.selection.clear();
        visual.selection.circle(0, 0, def.radius + 6).stroke({ width: 2, color: 0x86efac, alpha: 0.9 });
    }
}
