import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandController } from '#lib/client/input/CommandController.js';
import {
    FakeCanvas,
    dispatch,
    installControllerTestEnv,
    makeRenderer
} from '#lib/client/input/testing/testHarness.js';
import { makeStructureState } from '#lib/game/actions/makeStructureState.js';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { selectAllCombatNotice } from '#lib/game/ui/controlsReference.js';
import type { WarfrontAction } from '#lib/game/actions/types.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { validatePlacement } from '#lib/game/simulation/map/placement.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function firstUnit(state: WarfrontState, owner: number) {
    return Object.values(state.units).find(u => u.owner === owner)!;
}

describe('CommandController selection and orders', () => {
    let state: WarfrontState;
    let canvas: FakeCanvas;
    let win: EventTarget;
    let submitted: WarfrontAction[];
    let controller: CommandController;
    let renderer: ReturnType<typeof makeRenderer>;
    let unitId: string;
    let unitX: number;
    let unitY: number;

    let notices: { message: string; kind: 'error' | 'info' }[];
    let controlsHelpToggles: number;

    beforeEach(() => {
        win = installControllerTestEnv();
        notices = [];
        controlsHelpToggles = 0;

        state = makeTestState(2);
        state.phase = 'playing';
        const unit = firstUnit(state, 0);
        unitId = unit.id;
        unit.x = 400;
        unit.y = 300;
        unitX = 400;
        unitY = 300;

        canvas = new FakeCanvas();
        submitted = [];
        renderer = makeRenderer(canvas);

        controller = new CommandController(renderer, {
            getState: () => state,
            getVision: () => null,
            getLocalSlot: () => 0,
            canCommand: () => true,
            submit: action => submitted.push(action),
            onSelectionChange: () => {},
            onNotice: (message, kind) => notices.push({ message, kind }),
            onToggleControlsHelp: () => {
                controlsHelpToggles++;
            }
        });
    });

    afterEach(() => {
        controller?.destroy();
        vi.restoreAllMocks();
    });

    function selectUnit(): void {
        dispatch(canvas, 'pointerdown', { button: 0, clientX: unitX, clientY: unitY });
        dispatch(win, 'pointerup', { button: 0, clientX: unitX, clientY: unitY });
        expect(controller.selection.has(unitId)).toBe(true);
        submitted.length = 0;
    }

    function emptyClick(x: number, y: number): void {
        dispatch(canvas, 'pointerdown', { button: 0, clientX: x, clientY: y });
        dispatch(win, 'pointerup', { button: 0, clientX: x, clientY: y });
        dispatch(canvas, 'click', { button: 0, clientX: x, clientY: y });
    }

    function pressEscape(): void {
        const ev = new Event('keydown', { bubbles: true, cancelable: true }) as KeyboardEvent;
        Object.defineProperty(ev, 'key', { value: 'Escape' });
        Object.defineProperty(ev, 'target', { value: canvas });
        win.dispatchEvent(ev);
    }

    it('left-click on empty ground deselects units without issuing an order', () => {
        selectUnit();
        emptyClick(80, 80);

        expect(controller.selection.size).toBe(0);
        expect(submitted).toHaveLength(0);
    });

    it('Escape clears selection', () => {
        selectUnit();
        pressEscape();
        expect(controller.selection.size).toBe(0);
    });

    it('double-click selects all on-screen units of the same type', () => {
        const engineers = Object.values(state.units).filter(u => u.owner === 0);
        engineers[0]!.x = 400;
        engineers[0]!.y = 300;
        engineers[1]!.x = 450;
        engineers[1]!.y = 310;
        engineers[2]!.x = 480;
        engineers[2]!.y = 290;

        dispatch(canvas, 'pointerdown', { button: 0, clientX: 400, clientY: 300 });
        dispatch(win, 'pointerup', { button: 0, clientX: 400, clientY: 300 });
        // Second click on a sibling of the same type (not the same entity id)
        dispatch(canvas, 'pointerdown', { button: 0, clientX: 450, clientY: 310 });
        dispatch(win, 'pointerup', { button: 0, clientX: 450, clientY: 310 });

        expect(controller.selection.size).toBe(3);
        for (const eng of engineers) expect(controller.selection.has(eng.id)).toBe(true);
    });

    it('double-click selects all on-screen structures of the same type', () => {
        for (const u of Object.values(state.units)) {
            u.x = 10_000;
            u.y = 10_000;
        }
        const a = makeStructureState({
            id: 's_tower_a',
            owner: 0,
            type: 'tower',
            x: 400,
            y: 300,
            hp: STRUCTURE_TYPES.tower.maxHp,
            buildProgress: 1
        });
        const b = makeStructureState({
            id: 's_tower_b',
            owner: 0,
            type: 'tower',
            x: 450,
            y: 310,
            hp: STRUCTURE_TYPES.tower.maxHp,
            buildProgress: 1
        });
        const arty = makeStructureState({
            id: 's_arty',
            owner: 0,
            type: 'artillery',
            x: 420,
            y: 300,
            hp: STRUCTURE_TYPES.artillery.maxHp,
            buildProgress: 1
        });
        state.structures[a.id] = a;
        state.structures[b.id] = b;
        state.structures[arty.id] = arty;

        dispatch(canvas, 'pointerdown', { button: 0, clientX: 400, clientY: 300 });
        dispatch(win, 'pointerup', { button: 0, clientX: 400, clientY: 300 });
        dispatch(canvas, 'pointerdown', { button: 0, clientX: 450, clientY: 310 });
        dispatch(win, 'pointerup', { button: 0, clientX: 450, clientY: 310 });

        expect(controller.selection.has(a.id)).toBe(true);
        expect(controller.selection.has(b.id)).toBe(true);
        expect(controller.selection.has(arty.id)).toBe(false);
    });

    it('Ctrl/Cmd+A selects battle units and excludes engineers', () => {
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        state.units['tank_0'] = {
            id: 'tank_0',
            owner: 0,
            type: 'tank',
            x: hq.x + 40,
            y: hq.y,
            heading: 0,
            hp: 100,
            path: null,
            orders: [],
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0
        };
        const battleIds = Object.values(state.units)
            .filter(u => u.owner === 0 && u.type !== 'engineer')
            .map(u => u.id);

        const ev = new Event('keydown', { bubbles: true, cancelable: true }) as KeyboardEvent;
        Object.defineProperty(ev, 'key', { value: 'a' });
        Object.defineProperty(ev, 'metaKey', { value: true });
        Object.defineProperty(ev, 'target', { value: canvas });
        const prevented = vi.spyOn(ev, 'preventDefault');
        win.dispatchEvent(ev);

        expect(controller.selection.size).toBe(battleIds.length);
        for (const id of battleIds) expect(controller.selection.has(id)).toBe(true);
        expect(controller.selection.has(unitId)).toBe(false);
        expect(prevented).toHaveBeenCalled();
        expect(controller.mode.kind).toBe('normal');
        expect(notices).toEqual([
            { message: selectAllCombatNotice(battleIds.length), kind: 'info' }
        ]);
    });

    it.each(['?', 'F1'])('%s toggles the controls list', key => {
        const ev = new Event('keydown', { bubbles: true, cancelable: true }) as KeyboardEvent;
        Object.defineProperty(ev, 'key', { value: key });
        Object.defineProperty(ev, 'target', { value: canvas });
        const prevented = vi.spyOn(ev, 'preventDefault');
        win.dispatchEvent(ev);

        expect(controlsHelpToggles).toBe(1);
        expect(prevented).toHaveBeenCalled();
    });

    it('A without modifier enters attack-move mode when units are selected', () => {
        selectUnit();
        const ev = new Event('keydown', { bubbles: true, cancelable: true }) as KeyboardEvent;
        Object.defineProperty(ev, 'key', { value: 'a' });
        Object.defineProperty(ev, 'target', { value: canvas });
        win.dispatchEvent(ev);
        expect(controller.mode.kind).toBe('attackMove');
    });

    it('minimap order moves selected units to the world point and keeps selection', () => {
        selectUnit();
        expect(controller.minimapCommandAt(1200, 900, { attackMove: false, queue: false })).toBe(true);
        expect(controller.selection.has(unitId)).toBe(true);
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({ order: { kind: 'move', x: 1200, y: 900 } });
    });

    it('minimap order attack-moves when A-mode is armed, then returns to normal', () => {
        selectUnit();
        controller.setAttackMoveMode();
        expect(controller.minimapCommandAt(1200, 900, { attackMove: false, queue: false })).toBe(true);
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({ order: { kind: 'attackMove', x: 1200, y: 900 } });
        expect(controller.mode.kind).toBe('normal');
    });

    it('arming attack-move from the HUD draws no order path until the cursor is on the map', () => {
        selectUnit();
        const preview = vi.mocked(renderer.setOrderPathPreview);
        dispatch(win, 'pointermove', { clientX: 100, clientY: 100, target: new EventTarget() });
        preview.mockClear();

        controller.setAttackMoveMode();
        expect(controller.mode.kind).toBe('attackMove');
        expect(preview.mock.calls.some(([p]) => p !== null)).toBe(false);
        expect(submitted).toHaveLength(0);

        dispatch(win, 'pointermove', { clientX: 500, clientY: 400, target: canvas });
        expect(preview.mock.calls.some(([p]) => p !== null)).toBe(true);

        dispatch(win, 'pointermove', { clientX: 100, clientY: 100, target: new EventTarget() });
        expect(preview).toHaveBeenLastCalledWith(null);
        expect(submitted).toHaveLength(0);
    });

    it('minimap order does nothing without a selection', () => {
        expect(controller.minimapCommandAt(1200, 900, { attackMove: false, queue: false })).toBe(false);
        expect(submitted).toHaveLength(0);
    });

    it('moves on right-click and keeps selection', () => {
        selectUnit();

        dispatch(canvas, 'pointerdown', { button: 2, clientX: 80, clientY: 80 });
        dispatch(win, 'pointerup', { button: 2, clientX: 80, clientY: 80 });
        dispatch(canvas, 'contextmenu', { button: 2, clientX: 80, clientY: 80 });

        expect(controller.selection.has(unitId)).toBe(true);
        expect(submitted.length).toBeGreaterThanOrEqual(1);
        expect(submitted[0]).toMatchObject({ order: { kind: 'move', x: 80, y: 80 } });
    });

    it('pans on right-click drag without issuing a move command', () => {
        selectUnit();
        renderer.camera.x = 400;
        renderer.camera.y = 300;

        dispatch(canvas, 'pointerdown', { button: 2, clientX: 200, clientY: 200 });
        dispatch(win, 'pointermove', { button: 2, clientX: 260, clientY: 240 });
        dispatch(win, 'pointerup', { button: 2, clientX: 260, clientY: 240 });
        dispatch(canvas, 'contextmenu', { button: 2, clientX: 260, clientY: 240 });

        expect(renderer.camera.x).toBe(340);
        expect(renderer.camera.y).toBe(260);
        expect(submitted.filter(a => a.type === 'command')).toHaveLength(0);
    });

    it('attacks an enemy on right-click and keeps selection', () => {
        selectUnit();
        const enemy = firstUnit(state, 1);
        enemy.x = 120;
        enemy.y = 120;

        dispatch(canvas, 'pointerdown', { button: 2, clientX: 120, clientY: 120 });
        dispatch(win, 'pointerup', { button: 2, clientX: 120, clientY: 120 });
        dispatch(canvas, 'contextmenu', { button: 2, clientX: 120, clientY: 120 });

        expect(controller.selection.has(unitId)).toBe(true);
        expect(controller.selection.has(enemy.id)).toBe(false);
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({
            order: { kind: 'attack', targetId: enemy.id, x: 120, y: 120 }
        });
    });

    it('attacks an enemy on trackpad-style primary+contextmenu without selecting it', () => {
        selectUnit();
        const enemy = firstUnit(state, 1);
        enemy.x = 120;
        enemy.y = 120;

        // Trackpads often deliver button-0 pointer events plus contextmenu.
        dispatch(canvas, 'pointerdown', { button: 0, clientX: 120, clientY: 120 });
        dispatch(win, 'pointerup', { button: 0, clientX: 120, clientY: 120 });
        dispatch(canvas, 'contextmenu', { button: 0, clientX: 120, clientY: 120 });
        dispatch(canvas, 'click', { button: 0, clientX: 120, clientY: 120 });

        expect(controller.selection.has(unitId)).toBe(true);
        expect(controller.selection.has(enemy.id)).toBe(false);
        expect(submitted.filter(a => a.type === 'command')).toHaveLength(1);
        expect(submitted[0]).toMatchObject({
            order: { kind: 'attack', targetId: enemy.id }
        });
    });

    it('attacks an enemy on left-click when units are already selected', () => {
        selectUnit();
        const enemy = firstUnit(state, 1);
        enemy.x = 120;
        enemy.y = 120;

        dispatch(canvas, 'pointerdown', { button: 0, clientX: 120, clientY: 120 });
        dispatch(win, 'pointerup', { button: 0, clientX: 120, clientY: 120 });
        dispatch(canvas, 'click', { button: 0, clientX: 120, clientY: 120 });

        expect(controller.selection.has(unitId)).toBe(true);
        expect(controller.selection.has(enemy.id)).toBe(false);
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({
            order: { kind: 'attack', targetId: enemy.id }
        });
    });

    it('issues only one attack when left-click enemy is followed by window contextmenu', () => {
        selectUnit();
        const enemy = firstUnit(state, 1);
        enemy.x = 120;
        enemy.y = 120;

        dispatch(canvas, 'pointerdown', { button: 0, clientX: 120, clientY: 120 });
        dispatch(win, 'pointerup', { button: 0, clientX: 120, clientY: 120 });
        // Must hit the same EventTarget the router listens on (window), not canvas alone.
        dispatch(win, 'contextmenu', { button: 0, clientX: 120, clientY: 120 });

        expect(submitted.filter(a => a.type === 'command')).toHaveLength(1);
        expect(submitted[0]).toMatchObject({
            order: { kind: 'attack', targetId: enemy.id }
        });
    });

    it('does not steal HUD mouseup outside the canvas', () => {
        selectUnit();

        dispatch(win, 'mousedown', { button: 2, clientX: 900, clientY: 100 });
        dispatch(win, 'mouseup', { button: 2, clientX: 900, clientY: 100 });
        dispatch(win, 'auxclick', { button: 2, clientX: 900, clientY: 100 });

        expect(controller.selection.has(unitId)).toBe(true);
        expect(submitted).toHaveLength(0);
    });

    it('lasso replaces selection with units in the rect', () => {
        selectUnit();
        const other = Object.values(state.units).find(u => u.owner === 0 && u.id !== unitId);
        expect(other).toBeTruthy();
        other!.x = 200;
        other!.y = 200;

        dispatch(canvas, 'pointerdown', { button: 0, clientX: 150, clientY: 150 });
        dispatch(win, 'pointermove', { button: 0, clientX: 250, clientY: 250 });
        dispatch(win, 'pointerup', { button: 0, clientX: 250, clientY: 250 });
        dispatch(canvas, 'click', { button: 0, clientX: 250, clientY: 250 });

        expect(controller.selection.has(other!.id)).toBe(true);
        expect(controller.selection.has(unitId)).toBe(false);
        expect(submitted).toHaveLength(0);
    });

    it('A-mode then left-click ground attack-moves once then returns to normal', () => {
        selectUnit();
        controller.setAttackMoveMode();
        expect(controller.mode.kind).toBe('attackMove');

        dispatch(canvas, 'pointerdown', { button: 0, clientX: 80, clientY: 80 });
        dispatch(win, 'pointerup', { button: 0, clientX: 80, clientY: 80 });

        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({ order: { kind: 'attackMove', x: 80, y: 80 } });
        expect(controller.mode.kind).toBe('normal');
        expect(controller.selection.has(unitId)).toBe(true);
    });
});

