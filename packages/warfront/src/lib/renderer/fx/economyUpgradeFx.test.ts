import { describe, expect, it } from 'vitest';
import {
    createEconomyUpgradeFx,
    economyStructureGlowStyle,
    syncEconomyUpgradeFx,
    updateEconomyUpgradeFx,
    type EconomyUpgradeFxVisual
} from '#lib/renderer/fx/economyUpgradeFx.js';
import { Container, Texture } from 'pixi.js';

function makeVisual(
    type: string,
    opts?: { upgraded?: boolean; rootVisible?: boolean; detailVisible?: boolean }
): EconomyUpgradeFxVisual {
    const detail = new Container();
    const icon = new Container();
    if (opts?.detailVisible === false) detail.visible = false;
    return {
        type,
        detail,
        icon,
        root: { visible: opts?.rootVisible ?? true },
        structureGlow: {
            tint: 0,
            scale: { set: () => undefined },
            alpha: 0.35
        } as unknown as EconomyUpgradeFxVisual['structureGlow'],
        economyUpgradeFx: null,
        economyUpgraded: opts?.upgraded ?? false,
        radius: type === 'powerPlant' ? 20 : 16
    };
}

describe('createEconomyUpgradeFx', () => {
    it('returns null for non-economy structures', () => {
        expect(createEconomyUpgradeFx('factory', 24, Texture.EMPTY)).toBeNull();
    });

    it('builds extractor feeder structure and crystal tip hotspots', () => {
        const fx = createEconomyUpgradeFx('extractor', 16, Texture.EMPTY);
        expect(fx).not.toBeNull();
        expect(fx!.cores.length).toBe(8); // drill + 6 crystal tips
        expect(fx!.root.children).toContain(fx!.structure);
        expect(fx!.root.children).toContain(fx!.ring);
    });

    it('builds power plant cage, conduits, and part hotspots', () => {
        const fx = createEconomyUpgradeFx('powerPlant', 20, Texture.EMPTY);
        expect(fx).not.toBeNull();
        expect(fx!.cores.length).toBe(6);
        expect(fx!.root.children).toContain(fx!.structure);
    });
});

describe('economyStructureGlowStyle', () => {
    it('uses distinct upgraded tints for economy structures', () => {
        const base = economyStructureGlowStyle('extractor', false);
        const up = economyStructureGlowStyle('extractor', true);
        expect(up.tint).not.toBe(base.tint);

        const plantUp = economyStructureGlowStyle('powerPlant', true);
        const plantBase = economyStructureGlowStyle('powerPlant', false);
        expect(plantUp.tint).not.toBe(plantBase.tint);
    });
});

describe('syncEconomyUpgradeFx', () => {
    it('attaches glowing parts when upgraded and tears them down when not', () => {
        const visual = makeVisual('extractor');
        syncEconomyUpgradeFx(visual, true, Texture.EMPTY);
        expect(visual.economyUpgraded).toBe(true);
        expect(visual.economyUpgradeFx).not.toBeNull();
        expect(visual.detail.children).toContain(visual.economyUpgradeFx!.root);
        expect(visual.icon.children).toContain(visual.economyUpgradeFx!.iconMark);

        syncEconomyUpgradeFx(visual, false, Texture.EMPTY);
        expect(visual.economyUpgraded).toBe(false);
        expect(visual.economyUpgradeFx).toBeNull();
    });
});

describe('updateEconomyUpgradeFx', () => {
    it('shows detail FX in body mode and icon mark in icon mode', () => {
        const visual = makeVisual('powerPlant');
        syncEconomyUpgradeFx(visual, true, Texture.EMPTY);
        const fx = visual.economyUpgradeFx!;

        updateEconomyUpgradeFx('p1', visual, 1.2, false);
        expect(fx.root.visible).toBe(true);
        expect(fx.iconMark.visible).toBe(false);

        updateEconomyUpgradeFx('p1', visual, 1.2, true);
        expect(fx.root.visible).toBe(false);
        expect(fx.iconMark.visible).toBe(true);
    });

    it('hides FX when root is not visible', () => {
        const visual = makeVisual('extractor', { rootVisible: false });
        syncEconomyUpgradeFx(visual, true, Texture.EMPTY);
        updateEconomyUpgradeFx('e1', visual, 2, false);
        expect(visual.economyUpgradeFx!.root.visible).toBe(false);
        expect(visual.economyUpgradeFx!.iconMark.visible).toBe(false);
    });
});
