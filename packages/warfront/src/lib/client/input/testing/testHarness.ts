import { vi } from 'vitest';
import type { WarfrontRenderer } from '#lib/renderer/WarfrontRenderer.js';

export class FakeCanvas extends EventTarget {
    focus = vi.fn();
    style: Record<string, string> = {};
    getBoundingClientRect() {
        return {
            left: 0,
            top: 0,
            right: 800,
            bottom: 600,
            width: 800,
            height: 600,
            x: 0,
            y: 0,
            toJSON: () => ({})
        };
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
    pointerId: number;
    pointerType: string;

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
        this.pointerId = (init.pointerId as number) ?? 1;
        this.pointerType = (init.pointerType as string) ?? 'mouse';
    }
}

export function makeRenderer(canvas: FakeCanvas): WarfrontRenderer {
    return {
        app: { canvas },
        camera: { x: 400, y: 300, zoom: 1 },
        viewWidth: 800,
        viewHeight: 600,
        setSelection: vi.fn(),
        setLasso: vi.fn(),
        setPlacementPreview: vi.fn(),
        setOrderPathPreview: vi.fn()
    } as unknown as WarfrontRenderer;
}

/** `init.target` overrides `event.target` (e.g. a window-level move that is "over" the canvas). */
export function dispatch(target: EventTarget, type: string, init: Record<string, unknown> = {}) {
    const ev = new FakePointerEvent(type, init);
    if (init.target) Object.defineProperty(ev, 'target', { value: init.target });
    target.dispatchEvent(ev);
}

/** Stub rAF and install a fake `window` EventTarget for controller listeners. */
export function installControllerTestEnv(): EventTarget {
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
        void cb;
        return 1;
    }) as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame;

    const win = new EventTarget();
    (globalThis as unknown as { window: EventTarget }).window = win;
    return win;
}
