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

describe('CommandController control groups, stop, refresh, placement', () => {
    let state: WarfrontState;
    let canvas: FakeCanvas;
    let win: EventTarget;
    let submitted: WarfrontAction[];
    let selectionChanges: Set<string>[];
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
        canvas = new FakeCanvas();
        submitted = [];
        selectionChanges = [];
        controller = new CommandController(makeRenderer(canvas), {
            getState: () => state,
            getVision: () => null,
            getLocalSlot: () => 0,
            canCommand: () => true,
            submit: action => submitted.push(action),
            onSelectionChange: ids => selectionChanges.push(ids)
        });
    });

    afterEach(() => {
        controller?.destroy();
        vi.restoreAllMocks();
    });

    function pressKey(key: string, mods: { ctrlKey?: boolean; metaKey?: boolean } = {}): void {
        const ev = new Event('keydown', { bubbles: true, cancelable: true }) as KeyboardEvent;
        Object.defineProperty(ev, 'key', { value: key });
        Object.defineProperty(ev, 'ctrlKey', { value: mods.ctrlKey ?? false });
        Object.defineProperty(ev, 'metaKey', { value: mods.metaKey ?? false });
        Object.defineProperty(ev, 'target', { value: canvas });
        win.dispatchEvent(ev);
    }

    function emptyClick(x: number, y: number, shiftKey = false): void {
        dispatch(canvas, 'pointerdown', { button: 0, clientX: x, clientY: y, shiftKey });
        dispatch(win, 'pointerup', { button: 0, clientX: x, clientY: y, shiftKey });
        dispatch(canvas, 'click', { button: 0, clientX: x, clientY: y, shiftKey });
    }

    function findPlacementSpots(
        s: WarfrontState,
        structureType: 'powerPlant',
        count: number
    ): Array<{ x: number; y: number }> {
        const hq = Object.values(s.structures).find(st => st.owner === 0 && st.type === 'hq')!;
        const spots: Array<{ x: number; y: number }> = [];
        for (let x = hq.x + 80; x < hq.x + 500 && spots.length < count; x += 40) {
            for (let y = hq.y - 120; y < hq.y + 120 && spots.length < count; y += 40) {
                if (validatePlacement(s, structureType, x, y).ok) {
                    spots.push({ x, y });
                }
            }
        }
        return spots;
    }

    function placeAt(x: number, y: number, shiftKey: boolean): void {
        dispatch(win, 'pointermove', { button: 0, clientX: x, clientY: y, shiftKey });
        dispatch(canvas, 'pointerdown', { button: 0, clientX: x, clientY: y, shiftKey });
        dispatch(win, 'pointerup', { button: 0, clientX: x, clientY: y, shiftKey });
    }

    it('saves and recalls a control group; dead ids are pruned on recall', () => {
        controller.selection = new Set([unitId]);
        pressKey('1', { metaKey: true });

        controller.selection = new Set();
        pressKey('1');
        expect([...controller.selection]).toEqual([unitId]);

        delete state.units[unitId];
        pressKey('1');
        expect(controller.selection.size).toBe(0);
    });

    it('S key stops selected units', () => {
        controller.selection = new Set([unitId]);
        pressKey('s');
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({ type: 'stop', unitIds: [unitId] });
    });

    it('HUD verbs submit when canCommand; no-op when slot missing', () => {
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        controller.queueUnit(hq.id, 'engineer');
        controller.clearQueue(hq.id);
        controller.setAutoBuild(hq.id, 'engineer');
        controller.setHoldFire([hq.id], true);
        controller.setResearchProject('improvedExtraction', true);
        expect(submitted).toEqual([
            { type: 'queueUnit', slotIndex: 0, structureId: hq.id, unitType: 'engineer' },
            { type: 'clearQueue', slotIndex: 0, structureId: hq.id },
            { type: 'setAutoBuild', slotIndex: 0, structureId: hq.id, unitType: 'engineer' },
            { type: 'setHoldFire', slotIndex: 0, structureIds: [hq.id], holdFire: true },
            {
                type: 'setResearchProject',
                slotIndex: 0,
                projectId: 'improvedExtraction',
                active: true
            }
        ]);

        submitted.length = 0;
        controller.destroy();
        controller = new CommandController(makeRenderer(canvas), {
            getState: () => state,
            getVision: () => null,
            getLocalSlot: () => null,
            canCommand: () => true,
            submit: action => submitted.push(action),
            onSelectionChange: ids => selectionChanges.push(ids)
        });
        controller.queueUnit(hq.id, 'engineer');
        expect(submitted).toHaveLength(0);
    });

    it('demolishSelected uses demolishSelection (skips HQ)', () => {
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const factoryId = `s_demo_${state.nextEntityId++}`;
        state.structures[factoryId] = {
            id: factoryId,
            owner: 0,
            type: 'factory',
            x: hq.x + 100,
            y: hq.y,
            hp: 100,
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
        controller.selection = new Set([unitId, hq.id, factoryId]);
        controller.demolishSelected();
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({
            type: 'demolish',
            unitIds: [unitId],
            structureIds: [factoryId]
        });
    });

    it('refreshSelection drops dead entities and notifies', () => {
        controller.selection = new Set([unitId]);
        selectionChanges.length = 0;
        delete state.units[unitId];
        controller.refreshSelection();
        expect(controller.selection.size).toBe(0);
        expect(selectionChanges).toHaveLength(1);
        expect(selectionChanges[0]!.size).toBe(0);
    });

    it('shift+empty primary click clears selection (shift queues only on secondary)', () => {
        controller.selection = new Set([unitId]);
        emptyClick(80, 80, true);
        expect(controller.selection.size).toBe(0);
        expect(submitted).toHaveLength(0);
    });

    it('submits only one command when mouseup and contextmenu both fire', () => {
        controller.selection = new Set([unitId]);
        dispatch(win, 'mouseup', { button: 2, clientX: 80, clientY: 80 });
        dispatch(win, 'contextmenu', { button: 2, clientX: 80, clientY: 80 });
        expect(submitted.filter(a => a.type === 'command')).toHaveLength(1);
    });

    it('places a structure on primary confirm and cancels on Escape', () => {
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        let placeX = 0;
        let placeY = 0;
        let found = false;
        for (let x = hq.x + 80; x < hq.x + 400 && !found; x += 20) {
            for (let y = hq.y - 100; y < hq.y + 100; y += 20) {
                if (validatePlacement(state, 'powerPlant', x, y).ok) {
                    placeX = x;
                    placeY = y;
                    found = true;
                    break;
                }
            }
        }
        expect(found).toBe(true);

        controller.startPlacing('powerPlant');
        expect(controller.mode.kind).toBe('placing');
        dispatch(win, 'pointermove', { button: 0, clientX: placeX, clientY: placeY });
        dispatch(canvas, 'pointerdown', { button: 0, clientX: placeX, clientY: placeY });
        dispatch(win, 'pointerup', { button: 0, clientX: placeX, clientY: placeY });
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({ type: 'placeStructure', structureType: 'powerPlant' });
        expect(controller.mode.kind).toBe('normal');

        controller.startPlacing('powerPlant');
        pressKey('Escape');
        expect(controller.mode.kind).toBe('normal');
    });

    it('cancels placement on secondary click', () => {
        controller.startPlacing('powerPlant');
        dispatch(canvas, 'pointerdown', { button: 2, clientX: 100, clientY: 100 });
        dispatch(win, 'pointerup', { button: 2, clientX: 100, clientY: 100 });
        expect(controller.mode.kind).toBe('normal');
        expect(submitted).toHaveLength(0);
    });

    it('does not cancel placement on secondary drag pan', () => {
        controller.startPlacing('powerPlant');
        dispatch(canvas, 'pointerdown', { button: 2, clientX: 100, clientY: 100 });
        dispatch(win, 'pointermove', { button: 2, clientX: 160, clientY: 140 });
        dispatch(win, 'pointerup', { button: 2, clientX: 160, clientY: 140 });
        expect(controller.mode.kind).toBe('placing');
        expect(submitted).toHaveLength(0);
    });

    it('queues later placements in a session even after Shift is released', () => {
        const spots = findPlacementSpots(state, 'powerPlant', 3);
        expect(spots).toHaveLength(3);

        controller.startPlacing('powerPlant');
        placeAt(spots[0]!.x, spots[0]!.y, true);
        placeAt(spots[1]!.x, spots[1]!.y, true);
        placeAt(spots[2]!.x, spots[2]!.y, false);

        expect(submitted).toHaveLength(3);
        // First Shift-click queues (honors Shift); later placements always queue.
        expect(submitted.map(a => (a.type === 'placeStructure' ? a.queue : null))).toEqual([
            true,
            true,
            true
        ]);
        expect(controller.mode.kind).toBe('normal');
    });

    it('plain click on a fresh placement session replaces (queue false)', () => {
        const spots = findPlacementSpots(state, 'powerPlant', 1);
        expect(spots).toHaveLength(1);

        controller.startPlacing('powerPlant');
        placeAt(spots[0]!.x, spots[0]!.y, false);

        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({ type: 'placeStructure', queue: false });
        expect(controller.mode.kind).toBe('normal');
    });

    it('resets placement session queue flag after Escape', () => {
        const spots = findPlacementSpots(state, 'powerPlant', 2);
        expect(spots).toHaveLength(2);

        controller.startPlacing('powerPlant');
        placeAt(spots[0]!.x, spots[0]!.y, true);
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({ type: 'placeStructure', queue: true });
        expect(controller.mode.kind).toBe('placing');

        pressKey('Escape');
        expect(controller.mode.kind).toBe('normal');

        submitted.length = 0;
        controller.startPlacing('powerPlant');
        placeAt(spots[1]!.x, spots[1]!.y, false);
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({ type: 'placeStructure', queue: false });
        expect(controller.mode.kind).toBe('normal');
    });
});
