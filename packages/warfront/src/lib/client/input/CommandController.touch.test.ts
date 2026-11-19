import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandController } from '#lib/client/input/CommandController.js';
import { LONG_PRESS_MS } from '#lib/client/input/pointer/touchGestures.js';
import {
    FakeCanvas,
    dispatch,
    installControllerTestEnv,
    makeRenderer
} from '#lib/client/input/testing/testHarness.js';
import type { WarfrontAction } from '#lib/game/actions/types.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { validatePlacement } from '#lib/game/simulation/map/placement.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function firstUnit(state: WarfrontState, owner: number) {
    return Object.values(state.units).find(u => u.owner === owner)!;
}

describe('CommandController touch gestures', () => {
    let state: WarfrontState;
    let canvas: FakeCanvas;
    let win: EventTarget;
    let submitted: WarfrontAction[];
    let controller: CommandController;
    let unitId: string;

    beforeEach(() => {
        win = installControllerTestEnv();
        state = makeTestState(2);
        state.phase = 'playing';
        const unit = firstUnit(state, 0);
        unitId = unit.id;
        unit.x = 400;
        unit.y = 300;
        // Prefer an engineer when available for placement tests.
        const engineer = Object.values(state.units).find(u => u.owner === 0 && u.type === 'engineer');
        if (engineer) {
            unitId = engineer.id;
            engineer.x = 400;
            engineer.y = 300;
        }
        canvas = new FakeCanvas();
        submitted = [];
        controller = new CommandController(makeRenderer(canvas), {
            getState: () => state,
            getVision: () => null,
            getLocalSlot: () => 0,
            canCommand: () => true,
            submit: action => submitted.push(action),
            onSelectionChange: () => {}
        });
        controller.selection = new Set([unitId]);
    });

    afterEach(() => {
        controller?.destroy();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    function touchDown(x: number, y: number, pointerId = 1): void {
        dispatch(canvas, 'pointerdown', {
            button: 0,
            clientX: x,
            clientY: y,
            pointerId,
            pointerType: 'touch'
        });
    }

    function touchUp(x: number, y: number, pointerId = 1): void {
        dispatch(win, 'pointerup', {
            button: 0,
            clientX: x,
            clientY: y,
            pointerId,
            pointerType: 'touch'
        });
    }

    function touchTap(x: number, y: number, pointerId = 1): void {
        touchDown(x, y, pointerId);
        touchUp(x, y, pointerId);
        dispatch(canvas, 'click', {
            button: 0,
            clientX: x,
            clientY: y,
            pointerId,
            pointerType: 'touch'
        });
    }

    function findPlacementSpot(s: WarfrontState): { x: number; y: number } {
        const hq = Object.values(s.structures).find(st => st.owner === 0 && st.type === 'hq')!;
        for (let x = hq.x + 80; x < hq.x + 500; x += 40) {
            for (let y = hq.y - 120; y < hq.y + 120; y += 40) {
                if (validatePlacement(s, 'powerPlant', x, y).ok) {
                    return { x, y };
                }
            }
        }
        throw new Error('no placement spot');
    }

    it('queues primary ground moves when sticky Queue is on', () => {
        controller.setQueueOrders(true);
        touchTap(500, 300);
        const move = submitted.find(a => a.type === 'command');
        expect(move).toMatchObject({ type: 'command', queue: true });
    });

    it('does not queue primary ground moves when sticky Queue is off', () => {
        touchTap(500, 300);
        const move = submitted.find(a => a.type === 'command');
        expect(move).toMatchObject({ type: 'command', queue: false });
    });

    it('places on touch release and exits unless Chain is on', () => {
        const spot = findPlacementSpot(state);
        controller.startPlacing('powerPlant');
        // Aim: touch point is offset upward for preview; place uses cursor after move.
        dispatch(win, 'pointermove', {
            button: 0,
            clientX: spot.x,
            clientY: spot.y + 56,
            pointerId: 1,
            pointerType: 'touch'
        });
        touchDown(spot.x, spot.y + 56);
        touchUp(spot.x, spot.y + 56);
        expect(submitted.some(a => a.type === 'placeStructure')).toBe(true);
        expect(controller.mode.kind).toBe('normal');
    });

    it('keeps placing when Chain is on', () => {
        const spot = findPlacementSpot(state);
        controller.setChainPlace(true);
        controller.startPlacing('powerPlant');
        dispatch(win, 'pointermove', {
            button: 0,
            clientX: spot.x,
            clientY: spot.y + 56,
            pointerId: 1,
            pointerType: 'touch'
        });
        touchDown(spot.x, spot.y + 56);
        touchUp(spot.x, spot.y + 56);
        expect(submitted.some(a => a.type === 'placeStructure')).toBe(true);
        expect(controller.mode.kind).toBe('placing');
    });

    it('long-press while placing commits and stays in placing mode', () => {
        vi.useFakeTimers();
        const spot = findPlacementSpot(state);
        controller.startPlacing('powerPlant');
        dispatch(win, 'pointermove', {
            button: 0,
            clientX: spot.x,
            clientY: spot.y + 56,
            pointerId: 1,
            pointerType: 'touch'
        });
        touchDown(spot.x, spot.y + 56);
        vi.advanceTimersByTime(LONG_PRESS_MS + 10);
        expect(submitted.some(a => a.type === 'placeStructure')).toBe(true);
        expect(controller.mode.kind).toBe('placing');
        touchUp(spot.x, spot.y + 56);
        // No second place on release after long-press commit.
        expect(submitted.filter(a => a.type === 'placeStructure')).toHaveLength(1);
    });

    it('cancels placement on two-finger tap', () => {
        controller.startPlacing('powerPlant');
        touchDown(200, 200, 1);
        touchDown(220, 200, 2);
        touchUp(200, 200, 1);
        touchUp(220, 200, 2);
        expect(controller.mode.kind).toBe('normal');
    });

    it('pans the camera on two-finger drag', () => {
        const renderer = makeRenderer(canvas);
        controller.destroy();
        controller = new CommandController(renderer, {
            getState: () => state,
            getVision: () => null,
            getLocalSlot: () => 0,
            canCommand: () => true,
            submit: action => submitted.push(action),
            onSelectionChange: () => {}
        });
        const startX = renderer.camera.x;
        touchDown(200, 200, 1);
        touchDown(240, 200, 2);
        dispatch(win, 'pointermove', {
            button: 0,
            clientX: 280,
            clientY: 200,
            pointerId: 2,
            pointerType: 'touch'
        });
        expect(renderer.camera.x).not.toBe(startX);
    });

    it('issues a context command on map long-press release without drag', () => {
        vi.useFakeTimers();
        const enemy = Object.values(state.units).find(u => u.owner === 1);
        if (!enemy) return;
        enemy.x = 450;
        enemy.y = 300;
        touchDown(450, 300);
        vi.advanceTimersByTime(LONG_PRESS_MS + 10);
        expect(submitted.some(a => a.type === 'command')).toBe(false);
        touchUp(450, 300);
        expect(submitted.some(a => a.type === 'command')).toBe(true);
    });

    it('pans the camera on long-press then drag without issuing context', () => {
        vi.useFakeTimers();
        const renderer = makeRenderer(canvas);
        controller.destroy();
        controller = new CommandController(renderer, {
            getState: () => state,
            getVision: () => null,
            getLocalSlot: () => 0,
            canCommand: () => true,
            submit: action => submitted.push(action),
            onSelectionChange: () => {}
        });
        controller.selection = new Set([unitId]);
        const startX = renderer.camera.x;
        touchDown(200, 200);
        vi.advanceTimersByTime(LONG_PRESS_MS + 10);
        dispatch(win, 'pointermove', {
            button: 0,
            clientX: 260,
            clientY: 200,
            pointerId: 1,
            pointerType: 'touch'
        });
        expect(renderer.camera.x).not.toBe(startX);
        touchUp(260, 200);
        expect(submitted.some(a => a.type === 'command')).toBe(false);
    });
});
