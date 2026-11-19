import { describe, expect, it, vi } from 'vitest';
import {
    createExperimentalFx,
    updateExperimentalBodyFx,
    type ExperimentalBodyFxVisual,
    type ExperimentalFxBundle
} from '#lib/renderer/fx/experimentalBodyFx.js';
import { Container, Point, Texture } from 'pixi.js';

function mockExtras() {
    return {
        clear: vi.fn()
    };
}

function makeVisual(
    type: string,
    opts?: { rootVisible?: boolean; iconModeDetailVisible?: boolean; fx?: ExperimentalFxBundle | null }
): {
    visual: ExperimentalBodyFxVisual;
    extras: ReturnType<typeof mockExtras>;
    glow: { visible: boolean; position: { set: ReturnType<typeof vi.fn> } };
} {
    const extras = mockExtras();
    const glow = { visible: true, position: { set: vi.fn() }, tint: 0, alpha: 0, scale: { set: vi.fn() }, parent: null };
    const detail = new Container();
    const visual: ExperimentalBodyFxVisual = {
        type,
        detail,
        root: { visible: opts?.rootVisible ?? true },
        extras: extras as unknown as ExperimentalBodyFxVisual['extras'],
        bodyGlow: glow as unknown as ExperimentalBodyFxVisual['bodyGlow'],
        experimentalFx: opts?.fx ?? null,
        curX: 10,
        curY: 10,
        prevX: opts?.fx ? 0 : 10,
        prevY: opts?.fx ? 0 : 10
    };
    if (opts?.iconModeDetailVisible === false) {
        detail.visible = false;
    }
    return { visual, extras, glow };
}

describe('updateExperimentalBodyFx', () => {
    it('hides glow in icon mode without clearing extras Graphics', () => {
        const { visual, extras, glow } = makeVisual('stormColossus');
        updateExperimentalBodyFx('e1', visual, 1, true, 0.5);
        expect(extras.clear).not.toHaveBeenCalled();
        expect(glow.visible).toBe(false);
    });

    it('hides glow when root is not visible', () => {
        const { visual, extras, glow } = makeVisual('plasmaEngine', { rootVisible: false });
        updateExperimentalBodyFx('e2', visual, 1, false, 0);
        expect(extras.clear).not.toHaveBeenCalled();
        expect(glow.visible).toBe(false);
    });

    it('hides glow when detail is hidden', () => {
        const { visual, extras, glow } = makeVisual('infernalHowitzer', { iconModeDetailVisible: false });
        updateExperimentalBodyFx('e3', visual, 1, false, 0);
        expect(extras.clear).not.toHaveBeenCalled();
        expect(glow.visible).toBe(false);
    });

    it('updates core glow in body-local space', () => {
        const { visual, glow } = makeVisual('plasmaEngine');
        updateExperimentalBodyFx('e6', visual, 3, false, 0.8);
        expect(glow.visible).toBe(true);
        expect(glow.position.set).toHaveBeenCalledWith(-2, 0);
    });
});

describe('createExperimentalFx', () => {
    it('returns null for non-experimental types', () => {
        expect(createExperimentalFx('tank', Texture.EMPTY)).toBeNull();
    });

    it('animates storm leg rope points while moving', () => {
        const points = Array.from({ length: 8 }, () => new Point(0, 0));
        const fx: ExperimentalFxBundle = {
            root: new Container(),
            legs: [
                {
                    rope: { alpha: 1 } as never,
                    points,
                    hipX: -10,
                    hipY: 9,
                    side: 1,
                    lag: 0
                }
            ],
            rail: null,
            muzzle: null
        };
        const { visual } = makeVisual('stormColossus', { fx });
        visual.prevX = 0;
        visual.prevY = 0;
        visual.curX = 20;
        visual.curY = 0;
        updateExperimentalBodyFx('walk', visual, 1.4, false, 0);
        expect(points[0]!.x).toBe(-10);
        expect(points[points.length - 1]!.x).not.toBe(-10);
    });
});
