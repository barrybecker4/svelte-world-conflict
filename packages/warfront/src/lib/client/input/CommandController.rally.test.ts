import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandController } from '#lib/client/input/CommandController.js';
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

describe('CommandController factory rally', () => {
    let state: WarfrontState;
    let canvas: FakeCanvas;
    let win: EventTarget;
    let submitted: WarfrontAction[];
    let controller: CommandController;
    let factoryId: string;

    beforeEach(() => {
        win = installControllerTestEnv();

        state = makeTestState(2);
        state.phase = 'playing';
        factoryId = 's-factory-0';
        state.structures[factoryId] = {
            id: factoryId,
            owner: 0,
            type: 'factory',
            x: 400,
            y: 300,
            hp: 1000,
            buildProgress: 1,
            buildQueue: [],
            production: null,
            autoBuild: [],
            rallyX: null,
            rallyY: null,
            mineId: null,
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0,
            holdFire: false,
            heading: 0,
            blockedCells: [],
            shieldPool: 0,
            shieldQuietTicks: 0
        };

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
        controller.selection = new Set([factoryId]);
    });

    afterEach(() => {
        controller?.destroy();
        vi.restoreAllMocks();
    });

    it('sets rally on mouse right-click with a factory selected', () => {
        dispatch(canvas, 'pointerdown', { button: 2, clientX: 80, clientY: 80 });
        dispatch(win, 'pointerup', { button: 2, clientX: 80, clientY: 80 });
        dispatch(canvas, 'contextmenu', { button: 2, clientX: 80, clientY: 80 });

        expect(controller.selection.has(factoryId)).toBe(true);
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({
            type: 'setRally',
            structureId: factoryId,
            x: 80,
            y: 80
        });
    });

    it('sets rally after queueing units then right-clicking the map', () => {
        state.structures[factoryId]!.buildQueue = ['tank'];

        dispatch(canvas, 'pointerdown', { button: 2, clientX: 120, clientY: 90 });
        dispatch(win, 'pointerup', { button: 2, clientX: 120, clientY: 90 });
        dispatch(canvas, 'contextmenu', { button: 2, clientX: 120, clientY: 90 });

        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({
            type: 'setRally',
            structureId: factoryId,
            x: 120,
            y: 90
        });
    });

    it('sets rally when contextmenu coords miss the canvas (Mac quirk)', () => {
        // Seed lastCanvasPoint at the intended rally spot; contextmenu reports off-canvas coords.
        dispatch(win, 'pointermove', { button: 0, clientX: 200, clientY: 150 });

        dispatch(win, 'contextmenu', { button: 2, clientX: 900, clientY: 100 });

        expect(controller.selection.has(factoryId)).toBe(true);
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({
            type: 'setRally',
            structureId: factoryId,
            x: 200,
            y: 150
        });
    });

    it('sets rally on trackpad-style primary+contextmenu with a factory selected', () => {
        dispatch(canvas, 'pointerdown', { button: 0, clientX: 80, clientY: 80 });
        dispatch(win, 'pointerup', { button: 0, clientX: 80, clientY: 80 });
        // contextmenu is listened on window (capture); canvas-only dispatch never reaches it.
        dispatch(win, 'contextmenu', { button: 0, clientX: 80, clientY: 80 });
        dispatch(canvas, 'click', { button: 0, clientX: 80, clientY: 80 });

        expect(controller.selection.has(factoryId)).toBe(true);
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({
            type: 'setRally',
            structureId: factoryId,
            x: 80,
            y: 80
        });
    });

    it('sets rally on empty primary click with a factory selected (trackpad)', () => {
        dispatch(canvas, 'pointerdown', { button: 0, clientX: 80, clientY: 80 });
        dispatch(win, 'pointerup', { button: 0, clientX: 80, clientY: 80 });
        dispatch(canvas, 'click', { button: 0, clientX: 80, clientY: 80 });

        expect(controller.selection.has(factoryId)).toBe(true);
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({
            type: 'setRally',
            structureId: factoryId,
            x: 80,
            y: 80
        });
    });

    it('double-click empty deselects a factory after setting rally', () => {
        dispatch(canvas, 'pointerdown', { button: 0, clientX: 80, clientY: 80 });
        dispatch(win, 'pointerup', { button: 0, clientX: 80, clientY: 80 });
        dispatch(canvas, 'click', { button: 0, clientX: 80, clientY: 80 });
        expect(submitted).toHaveLength(1);
        submitted.length = 0;

        dispatch(canvas, 'pointerdown', { button: 0, clientX: 90, clientY: 90 });
        dispatch(win, 'pointerup', { button: 0, clientX: 90, clientY: 90 });
        dispatch(canvas, 'click', { button: 0, clientX: 90, clientY: 90 });

        expect(controller.selection.size).toBe(0);
        expect(submitted).toHaveLength(0);
    });
});

