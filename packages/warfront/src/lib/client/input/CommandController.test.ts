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
