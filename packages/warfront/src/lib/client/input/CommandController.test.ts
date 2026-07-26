import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandController } from '$lib/client/input/CommandController';
import {
    FakeCanvas,
    dispatch,
    installControllerTestEnv,
    makeRenderer
} from '$lib/client/input/testHarness';
import type { WarfrontAction } from '$lib/game/actions/types';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { validatePlacement } from '$lib/game/simulation/placement';
import { makeTestState } from '$lib/game/state/testStateFactory';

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

    beforeEach(() => {
        win = installControllerTestEnv();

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
            onSelectionChange: () => {}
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

    it('moves on empty click when units are selected', () => {
        selectUnit();
        emptyClick(80, 80);

        expect(controller.selection.has(unitId)).toBe(true);
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({ order: { kind: 'move', x: 80, y: 80 } });
    });

    it('double-click empty deselects', () => {
        selectUnit();
        emptyClick(80, 80);
        expect(submitted).toHaveLength(1);
        submitted.length = 0;

        emptyClick(90, 90);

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
    });

    it('A without modifier enters attack-move mode when units are selected', () => {
        selectUnit();
        const ev = new Event('keydown', { bubbles: true, cancelable: true }) as KeyboardEvent;
        Object.defineProperty(ev, 'key', { value: 'a' });
        Object.defineProperty(ev, 'target', { value: canvas });
        win.dispatchEvent(ev);
        expect(controller.mode.kind).toBe('attackMove');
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

describe('CommandController selectNextIdleEngineer', () => {
    let state: WarfrontState;
    let canvas: FakeCanvas;
    let win: EventTarget;
    let controller: CommandController;
    let renderer: ReturnType<typeof makeRenderer>;

    beforeEach(() => {
        win = installControllerTestEnv();

        state = makeTestState(2);
        state.phase = 'playing';
        canvas = new FakeCanvas();
        renderer = makeRenderer(canvas);
        controller = new CommandController(renderer, {
            getState: () => state,
            getVision: () => null,
            getLocalSlot: () => 0,
            canCommand: () => true,
            submit: () => {},
            onSelectionChange: () => {}
        });
    });

    afterEach(() => {
        controller?.destroy();
        vi.restoreAllMocks();
    });

    function ownEngineers() {
        return Object.values(state.units)
            .filter(u => u.owner === 0 && u.type === 'engineer')
            .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    }

    it('selects the first idle engineer and centers the camera', () => {
        const engineers = ownEngineers();
        expect(engineers.length).toBeGreaterThanOrEqual(2);
        engineers[0]!.x = 111;
        engineers[0]!.y = 222;

        const ok = controller.selectNextIdleEngineer();
        expect(ok).toBe(true);
        expect([...controller.selection]).toEqual([engineers[0]!.id]);
        expect(renderer.camera.x).toBe(111);
        expect(renderer.camera.y).toBe(222);
    });

    it('skips busy engineers when cycling', () => {
        const engineers = ownEngineers();
        expect(engineers.length).toBeGreaterThanOrEqual(2);
        engineers[0]!.orders = [{ kind: 'move', x: 10, y: 10 }];

        const ok = controller.selectNextIdleEngineer();
        expect(ok).toBe(true);
        expect([...controller.selection]).toEqual([engineers[1]!.id]);
    });

    it('cycles to the next idle engineer and wraps around', () => {
        const engineers = ownEngineers();
        expect(engineers.length).toBeGreaterThanOrEqual(2);

        expect(controller.selectNextIdleEngineer()).toBe(true);
        expect([...controller.selection]).toEqual([engineers[0]!.id]);

        expect(controller.selectNextIdleEngineer()).toBe(true);
        expect([...controller.selection]).toEqual([engineers[1]!.id]);

        for (let i = 2; i < engineers.length; i++) {
            expect(controller.selectNextIdleEngineer()).toBe(true);
            expect([...controller.selection]).toEqual([engineers[i]!.id]);
        }

        expect(controller.selectNextIdleEngineer()).toBe(true);
        expect([...controller.selection]).toEqual([engineers[0]!.id]);
    });

    it('returns false when no engineers are idle', () => {
        for (const engineer of ownEngineers()) {
            engineer.orders = [{ kind: 'move', x: 1, y: 1 }];
        }
        const before = new Set(controller.selection);
        expect(controller.selectNextIdleEngineer()).toBe(false);
        expect(controller.selection).toEqual(before);
    });

    it('E key selects the next idle engineer', () => {
        const engineers = ownEngineers();
        const ev = new Event('keydown', { bubbles: true, cancelable: true }) as KeyboardEvent;
        Object.defineProperty(ev, 'key', { value: 'e' });
        Object.defineProperty(ev, 'target', { value: canvas });
        win.dispatchEvent(ev);
        expect([...controller.selection]).toEqual([engineers[0]!.id]);
    });
});

describe('CommandController selectNextIdleFactory', () => {
    let state: WarfrontState;
    let canvas: FakeCanvas;
    let win: EventTarget;
    let controller: CommandController;
    let renderer: ReturnType<typeof makeRenderer>;

    beforeEach(() => {
        win = installControllerTestEnv();

        state = makeTestState(2);
        state.phase = 'playing';
        canvas = new FakeCanvas();
        renderer = makeRenderer(canvas);
        controller = new CommandController(renderer, {
            getState: () => state,
            getVision: () => null,
            getLocalSlot: () => 0,
            canCommand: () => true,
            submit: () => {},
            onSelectionChange: () => {}
        });
    });

    afterEach(() => {
        controller?.destroy();
        vi.restoreAllMocks();
    });

    function addFactory(id: string, x: number, y: number): void {
        state.structures[id] = {
            id,
            owner: 0,
            type: 'factory',
            x,
            y,
            hp: 900,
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
    }

    function ownIdleFactories() {
        return Object.values(state.structures)
            .filter(
                s =>
                    s.owner === 0 &&
                    (s.type === 'hq' || s.type === 'factory') &&
                    s.buildProgress >= 1 &&
                    s.production === null &&
                    s.buildQueue.length === 0
            )
            .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    }

    it('selects the first idle factory and centers the camera', () => {
        const factories = ownIdleFactories();
        expect(factories.length).toBeGreaterThanOrEqual(1);
        factories[0]!.x = 333;
        factories[0]!.y = 444;

        const ok = controller.selectNextIdleFactory();
        expect(ok).toBe(true);
        expect([...controller.selection]).toEqual([factories[0]!.id]);
        expect(renderer.camera.x).toBe(333);
        expect(renderer.camera.y).toBe(444);
    });

    it('skips busy factories when cycling', () => {
        addFactory('s-factory-a', 100, 100);
        addFactory('s-factory-b', 200, 200);
        const factories = ownIdleFactories();
        expect(factories.length).toBeGreaterThanOrEqual(2);
        factories[0]!.buildQueue = ['tank'];

        const ok = controller.selectNextIdleFactory();
        expect(ok).toBe(true);
        expect([...controller.selection]).toEqual([factories[1]!.id]);
    });

    it('cycles to the next idle factory and wraps around', () => {
        addFactory('s-factory-a', 100, 100);
        const factories = ownIdleFactories();
        expect(factories.length).toBeGreaterThanOrEqual(2);

        expect(controller.selectNextIdleFactory()).toBe(true);
        expect([...controller.selection]).toEqual([factories[0]!.id]);

        expect(controller.selectNextIdleFactory()).toBe(true);
        expect([...controller.selection]).toEqual([factories[1]!.id]);

        for (let i = 2; i < factories.length; i++) {
            expect(controller.selectNextIdleFactory()).toBe(true);
            expect([...controller.selection]).toEqual([factories[i]!.id]);
        }

        expect(controller.selectNextIdleFactory()).toBe(true);
        expect([...controller.selection]).toEqual([factories[0]!.id]);
    });

    it('returns false when no factories are idle', () => {
        for (const factory of ownIdleFactories()) {
            factory.production = { unitType: 'tank', progress: 0.1 };
        }
        const before = new Set(controller.selection);
        expect(controller.selectNextIdleFactory()).toBe(false);
        expect(controller.selection).toEqual(before);
    });

    it('skips incomplete factories', () => {
        for (const factory of ownIdleFactories()) {
            factory.production = { unitType: 'engineer', progress: 0.5 };
        }
        addFactory('s-factory-building', 150, 150);
        state.structures['s-factory-building']!.buildProgress = 0.4;

        expect(controller.selectNextIdleFactory()).toBe(false);
    });
});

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
