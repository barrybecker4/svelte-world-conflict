import type { CameraInput } from '$lib/client/input/camera/cameraInput';
import type { ControllerMode } from '$lib/client/input/controllerTypes';
import { clientToWorld, lassoScreenRect } from '$lib/client/input/pointer/clientToWorld';
import { isHudTarget, isMapSecondary, isOverCanvas } from '$lib/client/input/pointer/mapHitTest';
import {
    applyClickSelect,
    applyLassoSelect,
    emptyGroundIntent,
    type ClickSelectMemory
} from '$lib/client/input/pointer/pointerSelection';
import { SecondaryGesture } from '$lib/client/input/pointer/secondaryGesture';
import { hasAnySelection, pickAt, splitSelection } from '$lib/client/input/selection';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import type { VisionGrid } from '$lib/game/simulation/map/vision';
import { areAllied, isHostile } from '$lib/game/teams/teams';
import type { WarfrontRenderer } from '$lib/renderer/WarfrontRenderer';

const LASSO_THRESHOLD = 5;

/** Selection / mode / command surface the pointer router drives. */
export interface MapPointerHost {
    mode: ControllerMode;
    selection: Set<string>;
    renderer: WarfrontRenderer;
    getState: () => WarfrontState;
    getVision: () => VisionGrid | null;
    getLocalSlot: () => number | null;
    setMode: (mode: ControllerMode) => void;
    cancelMode: () => void;
    clearSelection: () => void;
    replaceSelection: (ids: Set<string>) => void;
    contextCommandAt: (clientX: number, clientY: number, queue: boolean) => void;
    issueGroundCommand: (x: number, y: number, queue: boolean) => void;
    issueAttackMoveCommand: (x: number, y: number, queue: boolean) => void;
    issueRallyAt: (clientX: number, clientY: number) => void;
    confirmPlacement: (keepPlacing: boolean) => void;
    refreshPlacementPreview: (cursorX: number, cursorY: number) => void;
}

/**
 * DOM listeners for map pointer / mouse / click / contextmenu.
 * Owns gesture state; delegates selection and orders to {@link MapPointerHost}.
 */
export class MapPointerRouter {
    private host: MapPointerHost;
    private canvas: HTMLCanvasElement;
    private camera: CameraInput;
    private secondary = new SecondaryGesture();
    private pointerDown: { x: number; y: number; button: number } | null = null;
    private lassoActive = false;
    private clickMemory: ClickSelectMemory = {
        lastClickAt: Number.NEGATIVE_INFINITY,
        lastClickId: null,
        lastClickUnitType: null
    };
    private cursor = { x: 0, y: 0 };
    private pendingEmpty: { clientX: number; clientY: number; shiftKey: boolean } | null = null;
    private lastEmptyMoveAt = Number.NEGATIVE_INFINITY;
    private rightPanActive = false;
    private detachFns: Array<() => void> = [];

    constructor(host: MapPointerHost, camera: CameraInput) {
        this.host = host;
        this.camera = camera;
        this.canvas = host.renderer.app.canvas;
    }

    /** Cursor used for placement confirm (follows last pointermove). */
    getCursor(): { x: number; y: number } {
        return this.cursor;
    }

    resetEmptyTiming(): void {
        this.lastEmptyMoveAt = Number.NEGATIVE_INFINITY;
    }

    attach(): void {
        const on = (
            target: HTMLElement | Window,
            type: string,
            fn: EventListener,
            options?: AddEventListenerOptions
        ) => {
            target.addEventListener(type, fn, options);
            this.detachFns.push(() => target.removeEventListener(type, fn, options));
        };

        on(window, 'contextmenu', e => this.onContextMenu(e as MouseEvent), { capture: true });
        on(this.canvas, 'click', e => this.onClick(e as MouseEvent));
        on(window, 'auxclick', e => this.onAuxClick(e as MouseEvent), { capture: true });
        on(window, 'mousedown', e => this.onMouseDown(e as MouseEvent), { capture: true });
        on(window, 'mouseup', e => this.onMouseUp(e as MouseEvent), { capture: true });
        on(this.canvas, 'pointerdown', e => this.onPointerDown(e as PointerEvent));
        on(window, 'pointermove', e => this.onPointerMove(e as PointerEvent));
        on(window, 'pointerup', e => this.onPointerUp(e as PointerEvent));
        on(this.canvas, 'wheel', e => this.camera.onWheel(e as WheelEvent, this.canvas), {
            passive: false
        });
    }

    destroy(): void {
        this.pendingEmpty = null;
        this.rightPanActive = false;
        for (const detach of this.detachFns) detach();
        this.detachFns = [];
    }

    private toWorld(clientX: number, clientY: number): { x: number; y: number } {
        return clientToWorld(this.canvas, this.host.renderer, clientX, clientY);
    }

    private hasSelectedUnits(): boolean {
        return splitSelection(this.host.getState(), this.host.selection).unitIds.length > 0;
    }

    private onMouseDown(e: MouseEvent): void {
        if (e.button !== 2 || !isMapSecondary(this.canvas, e, e.clientX, e.clientY)) return;
        this.secondary.armSecondary();
    }

    private onMouseUp(e: MouseEvent): void {
        if (e.button !== 2 || !isMapSecondary(this.canvas, e, e.clientX, e.clientY)) return;
        if (this.rightPanActive) return;
        this.handleSecondary(e.clientX, e.clientY, e.shiftKey);
    }

    private onAuxClick(e: MouseEvent): void {
        if (e.button !== 2 || !isMapSecondary(this.canvas, e, e.clientX, e.clientY)) return;
        if (this.rightPanActive) return;
        e.preventDefault();
        this.handleSecondary(e.clientX, e.clientY, e.shiftKey);
    }

    private onContextMenu(e: MouseEvent): void {
        if (
            !isMapSecondary(this.canvas, e, e.clientX, e.clientY) &&
            !hasAnySelection(this.host.getState(), this.host.selection)
        ) {
            return;
        }
        if (isHudTarget(this.canvas, e.target)) return;
        if (this.rightPanActive) {
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        this.handleSecondary(e.clientX, e.clientY, e.shiftKey);
    }

    private onClick(e: MouseEvent): void {
        if (!isOverCanvas(this.canvas, e.clientX, e.clientY)) return;

        if (this.secondary.shouldIgnoreClick()) {
            this.secondary.clearClickSuppress();
            this.pendingEmpty = null;
            return;
        }

        if (e.button === 2) {
            this.handleSecondary(e.clientX, e.clientY, e.shiftKey);
            return;
        }

        const pending = this.pendingEmpty;
        if (!pending) return;
        this.pendingEmpty = null;
        this.handleEmptyGroundClick(pending);
    }

    /** Shift+empty clears; shift queues only on the secondary/context path. */
    private handleEmptyGroundClick(pending: {
        clientX: number;
        clientY: number;
        shiftKey: boolean;
    }): void {
        const now = performance.now();
        const intent = emptyGroundIntent(
            this.host.getState(),
            this.host.selection,
            pending.shiftKey,
            now,
            this.lastEmptyMoveAt
        );
        if (intent.kind === 'clear') {
            this.host.clearSelection();
            return;
        }
        if (intent.kind === 'move') {
            const world = this.toWorld(pending.clientX, pending.clientY);
            this.host.issueGroundCommand(world.x, world.y, false);
            this.lastEmptyMoveAt = now;
            return;
        }
        if (intent.kind === 'rally') {
            this.host.issueRallyAt(pending.clientX, pending.clientY);
            this.lastEmptyMoveAt = now;
            return;
        }
        this.clickSelectAt(pending.clientX, pending.clientY, pending.shiftKey);
    }

    /** Right-click drag past the lasso threshold pans instead of issuing a command. */
    private maybeStartRightPan(clientX: number, clientY: number): void {
        if (this.rightPanActive || !this.pointerDown || this.pointerDown.button !== 2) return;

        const dx = clientX - this.pointerDown.x;
        const dy = clientY - this.pointerDown.y;
        if (Math.hypot(dx, dy) <= LASSO_THRESHOLD) return;

        this.rightPanActive = true;
        this.camera.beginPanDrag(this.pointerDown.x, this.pointerDown.y);
        this.camera.updatePanDrag(clientX, clientY);
        this.secondary.tryConsume();
    }

    private handleSecondary(clientX: number, clientY: number, queue: boolean): void {
        this.pendingEmpty = null;
        if (!this.secondary.tryConsume()) return;

        const { x, y } = this.secondary.resolveClientPoint(this.canvas, clientX, clientY);
        if (this.host.mode.kind === 'placing') {
            this.host.cancelMode();
            return;
        }
        this.host.contextCommandAt(x, y, queue);
    }

    private onPointerDown(e: PointerEvent): void {
        this.canvas.focus?.();
        this.secondary.noteCanvasPoint(e.clientX, e.clientY);
        this.pendingEmpty = null;
        this.secondary.onPointerDown(e.button === 2 || (e.buttons & 2) !== 0);

        if (e.button === 1) {
            e.preventDefault();
            this.camera.beginPanDrag(e.clientX, e.clientY);
            return;
        }
        this.pointerDown = { x: e.clientX, y: e.clientY, button: e.button };
        this.lassoActive = false;
    }

    private onPointerMove(e: PointerEvent): void {
        this.cursor = { x: e.clientX, y: e.clientY };
        if (isOverCanvas(this.canvas, e.clientX, e.clientY)) {
            this.secondary.noteCanvasPoint(e.clientX, e.clientY);
        }

        if (this.camera.updatePanDrag(e.clientX, e.clientY)) return;

        this.maybeStartRightPan(e.clientX, e.clientY);
        if (this.rightPanActive) return;

        if (this.host.mode.kind === 'placing') {
            this.host.refreshPlacementPreview(this.cursor.x, this.cursor.y);
            return;
        }

        if (this.pointerDown && this.pointerDown.button === 0) {
            this.updateLasso(e.clientX, e.clientY);
        }
    }

    private updateLasso(clientX: number, clientY: number): void {
        const down = this.pointerDown!;
        const dx = clientX - down.x;
        const dy = clientY - down.y;
        if (!this.lassoActive && Math.hypot(dx, dy) <= LASSO_THRESHOLD) return;
        this.lassoActive = true;
        this.host.renderer.setLasso(lassoScreenRect(this.canvas, down.x, down.y, clientX, clientY));
    }

    private onPointerUp(e: PointerEvent): void {
        if (e.button === 1) {
            this.camera.endPanDrag();
            return;
        }

        if (this.finishRightPan(e.button)) return;

        const down = this.pointerDown;
        this.pointerDown = null;
        this.host.renderer.setLasso(null);
        if (!down) return;

        const rect = this.canvas.getBoundingClientRect();
        if (down.x < rect.left || down.x > rect.right || down.y < rect.top || down.y > rect.bottom) {
            return;
        }

        const isSecondary =
            down.button === 2 || e.button === 2 || this.secondary.secondaryArmed;

        if (this.host.mode.kind === 'placing') {
            this.handlePlacingPointerUp(isSecondary, down.button, e.shiftKey);
            return;
        }

        if (isSecondary) {
            if (!this.secondary.suppressNextClick) {
                this.handleSecondary(e.clientX, e.clientY, e.shiftKey);
            }
            return;
        }

        if (down.button !== 0 || e.ctrlKey) return;

        if (this.lassoActive) {
            this.finishLasso(down, e.clientX, e.clientY, e.shiftKey);
            return;
        }

        if (this.host.mode.kind === 'attackMove') {
            this.handleAttackMovePointerUp(e);
            return;
        }

        this.handlePrimaryPointerUp(e);
    }

    private finishRightPan(button: number): boolean {
        const wasRightPan = this.rightPanActive && button === 2;
        if (!wasRightPan) return false;
        this.camera.endPanDrag();
        this.rightPanActive = false;
        this.pointerDown = null;
        this.host.renderer.setLasso(null);
        return true;
    }

    private handlePlacingPointerUp(
        isSecondary: boolean,
        button: number,
        shiftKey: boolean
    ): void {
        if (isSecondary) {
            this.secondary.tryConsume();
            this.host.cancelMode();
        } else if (button === 0) {
            this.host.confirmPlacement(shiftKey);
        }
    }

    private handleAttackMovePointerUp(e: PointerEvent): void {
        if (e.shiftKey) {
            this.host.clearSelection();
            return;
        }
        const world = this.toWorld(e.clientX, e.clientY);
        const state = this.host.getState();
        const slot = this.host.getLocalSlot();
        const picked = pickAt(state, world.x, world.y, slot, this.host.getVision());
        if (picked && slot !== null && areAllied(state, picked.owner, slot)) {
            this.clickSelectAt(e.clientX, e.clientY, false);
            this.host.setMode({ kind: 'normal' });
            return;
        }
        this.host.issueAttackMoveCommand(world.x, world.y, false);
        this.host.setMode({ kind: 'normal' });
    }

    private handlePrimaryPointerUp(e: PointerEvent): void {
        const world = this.toWorld(e.clientX, e.clientY);
        const slot = this.host.getLocalSlot();
        const state = this.host.getState();
        const picked = pickAt(state, world.x, world.y, slot, this.host.getVision());
        if (picked) {
            if (this.hasSelectedUnits() && slot !== null && isHostile(state, picked.owner, slot)) {
                this.host.contextCommandAt(e.clientX, e.clientY, e.shiftKey);
                // Consume so a following trackpad contextmenu cannot double-issue.
                this.secondary.tryConsume();
                return;
            }
            this.clickSelectAt(e.clientX, e.clientY, e.shiftKey);
            return;
        }
        this.pendingEmpty = { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey };
    }

    private finishLasso(
        down: { x: number; y: number },
        clientX: number,
        clientY: number,
        shiftKey: boolean
    ): void {
        this.host.replaceSelection(
            applyLassoSelect(
                this.host.getState(),
                this.host.selection,
                this.toWorld(down.x, down.y),
                this.toWorld(clientX, clientY),
                this.host.getLocalSlot(),
                shiftKey
            )
        );
    }

    private clickSelectAt(clientX: number, clientY: number, shiftKey: boolean): void {
        const world = this.toWorld(clientX, clientY);
        const { renderer } = this.host;
        const next = applyClickSelect(
            this.host.getState(),
            this.host.selection,
            world.x,
            world.y,
            this.host.getLocalSlot(),
            this.host.getVision(),
            shiftKey,
            performance.now(),
            this.clickMemory,
            renderer.camera,
            renderer.viewWidth,
            renderer.viewHeight
        );
        if (next.size === 0 && this.host.selection.size > 0 && !shiftKey) {
            this.host.clearSelection();
            return;
        }
        this.host.replaceSelection(next);
    }
}
