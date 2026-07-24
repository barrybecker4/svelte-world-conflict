import { describe, expect, it, vi } from 'vitest';
import { updateExperimentalBodyFx, type ExperimentalBodyFxVisual } from '$lib/renderer/experimentalBodyFx';

function mockExtras() {
    const chain = {
        clear: vi.fn(),
        circle: vi.fn(),
        rect: vi.fn(),
        poly: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        fill: vi.fn(),
        stroke: vi.fn(),
        rotation: 0
    };
    chain.clear.mockReturnValue(chain);
    chain.circle.mockReturnValue(chain);
    chain.rect.mockReturnValue(chain);
    chain.poly.mockReturnValue(chain);
    chain.moveTo.mockReturnValue(chain);
    chain.lineTo.mockReturnValue(chain);
    chain.fill.mockReturnValue(chain);
    chain.stroke.mockReturnValue(chain);
    return chain;
}

function makeVisual(
    type: string,
    opts: { iconModeDetailVisible?: boolean; rootVisible?: boolean } = {}
): { visual: ExperimentalBodyFxVisual; extras: ReturnType<typeof mockExtras>; glow: { visible: boolean } } {
    const extras = mockExtras();
    const glow = { visible: true, position: { set: vi.fn() }, tint: 0, alpha: 0, scale: { set: vi.fn() } };
    const visual: ExperimentalBodyFxVisual = {
        type,
        detail: { rotation: 0.3, visible: opts.iconModeDetailVisible !== false },
        root: { visible: opts.rootVisible !== false },
        extras: extras as unknown as ExperimentalBodyFxVisual['extras'],
        bodyGlow: glow as unknown as ExperimentalBodyFxVisual['bodyGlow'],
        curX: 10,
        curY: 10,
        prevX: 10,
        prevY: 10
    };
    return { visual, extras, glow };
}

describe('updateExperimentalBodyFx', () => {
    it('clears overlays and hides glow in icon mode', () => {
        const { visual, extras, glow } = makeVisual('stormColossus');
        updateExperimentalBodyFx('e1', visual, 1, true, 0.5);
        expect(extras.clear).toHaveBeenCalledOnce();
        expect(glow.visible).toBe(false);
        expect(extras.circle).not.toHaveBeenCalled();
        expect(extras.moveTo).not.toHaveBeenCalled();
    });

    it('clears overlays when fog-hidden (root invisible)', () => {
        const { visual, extras, glow } = makeVisual('plasmaEngine', { rootVisible: false });
        updateExperimentalBodyFx('e2', visual, 1, false, 0);
        expect(extras.clear).toHaveBeenCalledOnce();
        expect(glow.visible).toBe(false);
        expect(extras.rect).not.toHaveBeenCalled();
    });

    it('clears overlays when detail sprite is off (icon LOD)', () => {
        const { visual, extras, glow } = makeVisual('infernalHowitzer', { iconModeDetailVisible: false });
        updateExperimentalBodyFx('e3', visual, 1, false, 0);
        expect(extras.clear).toHaveBeenCalledOnce();
        expect(glow.visible).toBe(false);
        expect(extras.circle).not.toHaveBeenCalled();
    });

    it('draws storm struts at detail LOD', () => {
        const { visual, extras, glow } = makeVisual('stormColossus');
        updateExperimentalBodyFx('e4', visual, 1.25, false, 0);
        expect(extras.clear).toHaveBeenCalledOnce();
        expect(glow.visible).toBe(true);
        expect(extras.moveTo).toHaveBeenCalled();
        expect(extras.stroke).toHaveBeenCalled();
    });

    it('draws howitzer barrel overlay and intensifies on attack pulse', () => {
        const idle = makeVisual('infernalHowitzer');
        updateExperimentalBodyFx('e5', idle.visual, 2, false, 0);
        const idleCircles = idle.extras.circle.mock.calls.length;

        const firing = makeVisual('infernalHowitzer');
        updateExperimentalBodyFx('e5', firing.visual, 2, false, 0.9);
        expect(firing.extras.circle.mock.calls.length).toBeGreaterThanOrEqual(idleCircles);
        expect(firing.glow.visible).toBe(true);
        expect(firing.extras.poly).not.toHaveBeenCalled();
        expect(firing.extras.moveTo).toHaveBeenCalled();
    });

    it('draws plasma fins and extended rail on attack', () => {
        const { visual, extras, glow } = makeVisual('plasmaEngine');
        updateExperimentalBodyFx('e6', visual, 3, false, 0.8);
        expect(glow.visible).toBe(true);
        expect(extras.poly).toHaveBeenCalled();
        expect(extras.rect).toHaveBeenCalled();
        // Extended rail tip past the idle tip (~20).
        const tipRects = extras.rect.mock.calls.filter(args => (args[0] as number) > 20);
        expect(tipRects.length).toBeGreaterThan(0);
    });
});
