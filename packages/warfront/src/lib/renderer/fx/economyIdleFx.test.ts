import { describe, expect, it } from 'vitest';
import {
    createEconomyIdleFx,
    updateEconomyIdleFx,
    type EconomyIdleFxVisual
} from '#lib/renderer/fx/economyIdleFx.js';
import { Container, Texture } from 'pixi.js';

function makeVisual(type: string, opts?: { rootVisible?: boolean; upgraded?: boolean }): EconomyIdleFxVisual {
    return {
        type,
        detail: new Container(),
        root: { visible: opts?.rootVisible ?? true },
        economyIdleFx: null,
        economyUpgraded: opts?.upgraded ?? false,
        radius: type === 'powerPlant' ? 20 : 16
    };
}

describe('createEconomyIdleFx', () => {
    it('returns null for non-economy structures', () => {
        expect(createEconomyIdleFx('factory', 24, Texture.EMPTY)).toBeNull();
    });

    it('builds extractor suction rings and mass motes', () => {
        const fx = createEconomyIdleFx('extractor', 16, Texture.EMPTY);
        expect(fx).not.toBeNull();
        expect(fx!.sprites.length).toBe(7); // 6 motes + tip
        expect(fx!.rings.length).toBe(4);
        expect(fx!.root.children).toContain(fx!.rings[0]!);
    });

    it('builds power plant orange core glow sprites', () => {
        const fx = createEconomyIdleFx('powerPlant', 20, Texture.EMPTY);
        expect(fx).not.toBeNull();
        expect(fx!.sprites.length).toBe(2);
    });
});

describe('updateEconomyIdleFx', () => {
    it('animates extractor motes toward the drill', () => {
        const visual = makeVisual('extractor');
        visual.economyIdleFx = createEconomyIdleFx('extractor', 16, Texture.EMPTY);
        visual.detail.addChild(visual.economyIdleFx!.root);

        updateEconomyIdleFx('e1', visual, 1.5, false, true);
        expect(visual.economyIdleFx!.root.visible).toBe(true);
        const mote = visual.economyIdleFx!.sprites[0]!;
        expect(mote.alpha).toBeGreaterThan(0);
    });

    it('pulses power plant core alpha', () => {
        const visual = makeVisual('powerPlant');
        visual.economyIdleFx = createEconomyIdleFx('powerPlant', 20, Texture.EMPTY);

        updateEconomyIdleFx('p1', visual, 0.4, false, true);
        const a0 = visual.economyIdleFx!.sprites[1]!.alpha;
        updateEconomyIdleFx('p1', visual, 0.4 + Math.PI / 2.6, false, true);
        const a1 = visual.economyIdleFx!.sprites[1]!.alpha;
        expect(Math.abs(a1 - a0)).toBeGreaterThan(0.05);
    });

    it('boosts power plant core when upgraded', () => {
        const base = makeVisual('powerPlant', { upgraded: false });
        base.economyIdleFx = createEconomyIdleFx('powerPlant', 20, Texture.EMPTY);
        const up = makeVisual('powerPlant', { upgraded: true });
        up.economyIdleFx = createEconomyIdleFx('powerPlant', 20, Texture.EMPTY);

        // Same id → same phase; upgraded scales the core larger.
        updateEconomyIdleFx('p1', base, 0.4, false, true);
        updateEconomyIdleFx('p1', up, 0.4, false, true);
        expect(up.economyIdleFx!.sprites[1]!.scale.x).toBeGreaterThan(base.economyIdleFx!.sprites[1]!.scale.x);
        expect(up.economyIdleFx!.sprites[1]!.alpha).toBeGreaterThan(base.economyIdleFx!.sprites[1]!.alpha);
    });

    it('hides FX when inactive or in icon mode', () => {
        const visual = makeVisual('extractor');
        visual.economyIdleFx = createEconomyIdleFx('extractor', 16, Texture.EMPTY);

        updateEconomyIdleFx('e1', visual, 1, true, true);
        expect(visual.economyIdleFx!.root.visible).toBe(false);

        updateEconomyIdleFx('e1', visual, 1, false, false);
        expect(visual.economyIdleFx!.root.visible).toBe(false);
    });
});
