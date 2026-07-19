import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandController } from '$lib/client/input/CommandController';
import type { WarfrontAction } from '$lib/game/actions/types';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { makeTestState } from '$lib/game/state/testStateFactory';
import type { WarfrontRenderer } from '$lib/renderer/WarfrontRenderer';

class FakeCanvas extends EventTarget {
    focus = vi.fn();
    style: Record<string, string> = {};
    getBoundingClientRect() {
        return { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0, toJSON: () => ({}) };
    }
}

class FakePointerEvent extends Event {
    button: number;
    buttons: number;
    clientX: number;
    clientY: number;
    ctrlKey: boolean;
    shiftKey: boolean;
    metaKey: boolean;
    altKey: boolean;

    constructor(type: string, init: Record<string, unknown> = {}) {
        super(type, { bubbles: true, cancelable: true });
        this.button = (init.button as number) ?? 0;
        this.buttons = (init.buttons as number) ?? 0;
        this.clientX = (init.clientX as number) ?? 0;
        this.clientY = (init.clientY as number) ?? 0;
        this.ctrlKey = (init.ctrlKey as boolean) ?? false;
        this.shiftKey = (init.shiftKey as boolean) ?? false;
        this.metaKey = (init.metaKey as boolean) ?? false;
        this.altKey = (init.altKey as boolean) ?? false;
    }
}

function firstUnit(state: WarfrontState, owner: number) {
    return Object.values(state.units).find(u => u.owner === owner)!;
}

function makeRenderer(canvas: FakeCanvas): WarfrontRenderer {
    return {
        app: { canvas },
        camera: { x: 400, y: 300, zoom: 1 },
        viewWidth: 800,
        viewHeight: 600,
        setSelection: vi.fn(),
        setLasso: vi.fn(),
        setPlacementPreview: vi.fn()
    } as unknown as WarfrontRenderer;
}

function dispatch(target: EventTarget, type: string, init: Record<string, unknown> = {}) {
    target.dispatchEvent(new FakePointerEvent(type, init));
}

describe('CommandController selection and orders', () => {
    let state: WarfrontState;
    let canvas: FakeCanvas;
    let win: EventTarget;
    let submitted: WarfrontAction[];
    let controller: CommandController;
    let unitId: string;
    let unitX: number;
    let unitY: number;

    beforeEach(() => {
        globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
            void cb;
            return 1;
        }) as typeof requestAnimationFrame;
        globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;

        win = new EventTarget();
        const realAdd = win.addEventListener.bind(win);
        const realRemove = win.removeEventListener.bind(win);
        win.addEventListener = ((type, fn, options) => {
            realAdd(type, fn as EventListener, options as AddEventListenerOptions);
        }) as typeof win.addEventListener;
        win.removeEventListener = ((type, fn, options) => {
            realRemove(type, fn as EventListener, options as AddEventListenerOptions);
        }) as typeof win.removeEventListener;
        (globalThis as unknown as { window: EventTarget }).window = win;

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

        controller = new CommandController(makeRenderer(canvas), {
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

    it('attack-moves on empty click when units are selected', () => {
        selectUnit();
        emptyClick(80, 80);

        expect(controller.selection.has(unitId)).toBe(true);
        expect(submitted).toHaveLength(1);
        expect(submitted[0]).toMatchObject({ order: { kind: 'attackMove', x: 80, y: 80 } });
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

    it('attack-moves on right-click and keeps selection', () => {
        selectUnit();

        dispatch(canvas, 'pointerdown', { button: 2, clientX: 80, clientY: 80 });
        dispatch(win, 'pointerup', { button: 2, clientX: 80, clientY: 80 });
        dispatch(canvas, 'contextmenu', { button: 2, clientX: 80, clientY: 80 });

        expect(controller.selection.has(unitId)).toBe(true);
        expect(submitted.length).toBeGreaterThanOrEqual(1);
        expect(submitted[0]).toMatchObject({ order: { kind: 'attackMove', x: 80, y: 80 } });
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
        globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
            void cb;
            return 1;
        }) as typeof requestAnimationFrame;
        globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;

        win = new EventTarget();
        (globalThis as unknown as { window: EventTarget }).window = win;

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
            autoBuild: null,
            rallyX: null,
            rallyY: null,
            mineId: null,
            researchProjectId: null,
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0,
            heading: 0,
            blockedCells: []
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
        globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
            void cb;
            return 1;
        }) as typeof requestAnimationFrame;
        globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;

        win = new EventTarget();
        (globalThis as unknown as { window: EventTarget }).window = win;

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
        globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
            void cb;
            return 1;
        }) as typeof requestAnimationFrame;
        globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;

        win = new EventTarget();
        (globalThis as unknown as { window: EventTarget }).window = win;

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
            autoBuild: null,
            rallyX: null,
            rallyY: null,
            mineId: null,
            researchProjectId: null,
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0,
            heading: 0,
            blockedCells: []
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
