import type { CameraInput } from '#lib/client/input/camera/cameraInput.js';
import type { ControllerMode } from '#lib/client/input/controllerTypes.js';
import { clientToWorld, lassoScreenRect } from '#lib/client/input/pointer/clientToWorld.js';
import { isHudTarget, isMapSecondary, isOverCanvas } from '#lib/client/input/pointer/mapHitTest.js';
import {
    applyMultiTouchDown,
    applyMultiTouchMove,
    applyMultiTouchUp,
    clearMultiTouch,
    createMultiTouchSession,
    TOUCH_SLOP_PX,
    type MultiTouchSession
} from '#lib/client/input/pointer/multiTouchCamera.js';
import {
    applyClickSelect,
    applyLassoSelect,
    DOUBLE_CLICK_MS,
    emptyGroundIntent,
    type ClickSelectMemory
} from '#lib/client/input/pointer/pointerSelection.js';
import { SecondaryGesture } from '#lib/client/input/pointer/secondaryGesture.js';
import {
    cancelLongPress,
    createLongPressTracker,
    noteLongPressMove,
    touchAimClientPoint,
    type LongPressTracker
} from '#lib/client/input/pointer/touchGestures.js';
import { hasAnySelection, pickAt, splitSelection } from '#lib/client/input/selection/index.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { VisionGrid } from '#lib/game/simulation/map/vision.js';
import { areAllied, isHostile } from '#lib/game/teams/teams.js';
import type { WarfrontRenderer } from '#lib/renderer/WarfrontRenderer.js';

const LASSO_THRESHOLD = TOUCH_SLOP_PX;

/** Selection / mode / command surface the pointer router drives. */
export interface MapPointerHost {
    mode: ControllerMode;
    selection: Set<string>;
    renderer: WarfrontRenderer;
    /** Sticky Queue toggle (touch HUD); OR'd with Shift for context. */
    queueOrders: boolean;
    /** Sticky Chain toggle while placing (touch HUD). */
    chainPlace: boolean;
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
    /** World cursor while attack-move is armed. The host recomputes only on a new cell. */
    refreshAttackMovePreview: (worldX: number, worldY: number) => void;
    /** Cursor left the map (over HUD): drop the attack-move hover path. */
    clearAttackMovePreview: () => void;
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
    private pointerDown: {
        x: number;
        y: number;
        button: number;
        pointerId: number;
        pointerType: string;
    } | null = null;
    private lassoActive = false;
    private clickMemory: ClickSelectMemory = {
        lastClickAt: Number.NEGATIVE_INFINITY,
        lastClickId: null,
        lastClickUnitType: null,
        lastClickStructureType: null
    };
    private cursor = { x: 0, y: 0 };
    /** Last pointer move was over the map canvas itself (not a HUD panel layered on top). */
    private cursorOnMap = false;
    private pendingEmpty: {
        clientX: number;
        clientY: number;
        shiftKey: boolean;
        pointerType: string;
    } | null = null;
    private lastEmptyMoveAt = Number.NEGATIVE_INFINITY;
    private rightPanActive = false;
    private multi: MultiTouchSession = createMultiTouchSession();
    /** One-finger gesture suppressed after second finger joins. */
    private oneFingerAborted = false;
    private longPress: LongPressTracker | null = null;
    /** Long-press held still; drag will pan, lift without drag issues context. */
    private touchPanArmed = false;
    /** One-finger pan active after long-press + drag. */
    private touchPanActive = false;
    /** Touch placement already committed by long-press; skip place-on-release. */
    private touchPlaceCommitted = false;
    /** Touch double-tap empty/enemy issued context; suppress follow-up primary. */
    private contextFromTouchDouble = false;
    private detachFns: Array<() => void> = [];

    constructor(host: MapPointerHost, camera: CameraInput) {
        this.host = host;
        this.camera = camera;
        this.canvas = host.renderer.app.canvas;
    }

    /** True when the last pointer position was on the map rather than over HUD chrome. */
    isCursorOnMap(): boolean {
        return this.cursorOnMap;
    }

    /** Cursor used for placement confirm (follows last pointermove / touch aim). */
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
        on(window, 'pointercancel', e => this.onPointerUp(e as PointerEvent));
        on(this.canvas, 'wheel', e => this.camera.onWheel(e as WheelEvent, this.canvas), {
            passive: false
        });
    }

    destroy(): void {
        this.pendingEmpty = null;
        this.rightPanActive = false;
        this.clearTouchPan();
        cancelLongPress(this.longPress);
        this.longPress = null;
        clearMultiTouch(this.multi);
        for (const detach of this.detachFns) detach();
        this.detachFns = [];
    }

    private clearTouchPan(): void {
        if (this.touchPanActive) {
            this.camera.endPanDrag();
        }
        this.touchPanArmed = false;
        this.touchPanActive = false;
    }

    private toWorld(clientX: number, clientY: number): { x: number; y: number } {
        return clientToWorld(this.canvas, this.host.renderer, clientX, clientY);
    }

    private hasSelectedUnits(): boolean {
        return splitSelection(this.host.getState(), this.host.selection).unitIds.length > 0;
    }

    private effectiveQueue(shiftKey: boolean): boolean {
        return shiftKey || this.host.queueOrders;
    }

    private onMouseDown(e: MouseEvent): void {
        if (e.button !== 2 || !isMapSecondary(this.canvas, e, e.clientX, e.clientY)) return;
        this.secondary.armSecondary();
    }

    private onMouseUp(e: MouseEvent): void {
        if (e.button !== 2 || !isMapSecondary(this.canvas, e, e.clientX, e.clientY)) return;
        if (this.rightPanActive) return;
        this.handleSecondary(e.clientX, e.clientY, this.effectiveQueue(e.shiftKey));
    }

    private onAuxClick(e: MouseEvent): void {
        if (e.button !== 2 || !isMapSecondary(this.canvas, e, e.clientX, e.clientY)) return;
        if (this.rightPanActive) return;
        e.preventDefault();
        this.handleSecondary(e.clientX, e.clientY, this.effectiveQueue(e.shiftKey));
    }

    private onContextMenu(e: MouseEvent): void {
        // Touch long-press must not open the browser menu or double-fire secondary.
        if ((e as PointerEvent).pointerType === 'touch' || this.isTouchContextMenu(e)) {
            e.preventDefault();
            e.stopPropagation();
            return;
        }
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
        this.handleSecondary(e.clientX, e.clientY, this.effectiveQueue(e.shiftKey));
    }

    private isTouchContextMenu(e: MouseEvent): boolean {
        // iOS often omits pointerType on contextmenu; suppress when a touch long-press is armed.
        return this.longPress?.pointerType === 'touch' || this.multi.multiActive;
    }

    private onClick(e: MouseEvent): void {
        if (!isOverCanvas(this.canvas, e.clientX, e.clientY)) return;

        if (this.secondary.shouldIgnoreClick()) {
            this.secondary.clearClickSuppress();
            this.pendingEmpty = null;
            return;
        }

        if (this.contextFromTouchDouble) {
            this.contextFromTouchDouble = false;
            this.pendingEmpty = null;
            return;
        }

        if (e.button === 2) {
            this.handleSecondary(e.clientX, e.clientY, this.effectiveQueue(e.shiftKey));
            return;
        }

        const pending = this.pendingEmpty;
        if (!pending) return;
        this.pendingEmpty = null;
        this.handleEmptyGroundClick(pending);
    }

    /** Shift+empty clears on mouse; sticky Queue queues primary moves. */
    private handleEmptyGroundClick(pending: {
        clientX: number;
        clientY: number;
        shiftKey: boolean;
        pointerType: string;
    }): void {
        const now = performance.now();

        // Touch double-tap empty → context move (not desktop clear-selection).
        if (
            pending.pointerType === 'touch' &&
            this.hasSelectedUnits() &&
            now - this.lastEmptyMoveAt < DOUBLE_CLICK_MS
        ) {
            this.host.contextCommandAt(
                pending.clientX,
                pending.clientY,
                this.effectiveQueue(pending.shiftKey)
            );
            this.contextFromTouchDouble = true;
            this.lastEmptyMoveAt = now;
            return;
        }

        const intent = emptyGroundIntent(
            this.host.getState(),
            this.host.selection,
            pending.shiftKey,
            now,
            this.lastEmptyMoveAt,
            pending.pointerType
        );
        if (intent.kind === 'clear') {
            this.host.clearSelection();
            return;
        }
        if (intent.kind === 'move') {
            const world = this.toWorld(pending.clientX, pending.clientY);
            this.host.issueGroundCommand(world.x, world.y, this.host.queueOrders);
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

    private abortOneFingerGesture(): void {
        this.oneFingerAborted = true;
        cancelLongPress(this.longPress);
        this.longPress = null;
        this.clearTouchPan();
        this.lassoActive = false;
        this.pointerDown = null;
        this.touchPlaceCommitted = false;
        this.host.renderer.setLasso(null);
        this.pendingEmpty = null;
    }

    private onPointerDown(e: PointerEvent): void {
        this.canvas.focus?.();
        this.secondary.noteCanvasPoint(e.clientX, e.clientY);
        this.pendingEmpty = null;
        this.secondary.onPointerDown(e.button === 2 || (e.buttons & 2) !== 0);

        if (e.pointerType === 'touch' || e.pointerType === 'pen') {
            const { abortOneFinger } = applyMultiTouchDown(
                this.multi,
                e.pointerId,
                e.clientX,
                e.clientY,
                performance.now()
            );
            if (abortOneFinger) {
                this.abortOneFingerGesture();
                e.preventDefault();
                return;
            }
        }

        if (this.multi.multiActive) {
            e.preventDefault();
            return;
        }

        if (e.button === 1) {
            e.preventDefault();
            this.camera.beginPanDrag(e.clientX, e.clientY);
            return;
        }

        this.oneFingerAborted = false;
        this.touchPlaceCommitted = false;
        this.pointerDown = {
            x: e.clientX,
            y: e.clientY,
            button: e.button,
            pointerId: e.pointerId,
            pointerType: e.pointerType || 'mouse'
        };
        this.lassoActive = false;

        const aim = touchAimClientPoint(e.clientX, e.clientY, this.pointerDown.pointerType);
        this.cursor = aim;
        if (this.host.mode.kind === 'placing') {
            this.host.refreshPlacementPreview(aim.x, aim.y);
        }

        if (e.button === 0 && (e.pointerType === 'touch' || e.pointerType === 'pen')) {
            this.armLongPress(e);
        }
    }

    private armLongPress(e: PointerEvent): void {
        cancelLongPress(this.longPress);
        this.touchPanArmed = false;
        this.touchPanActive = false;
        const pointerId = e.pointerId;
        const clientX = e.clientX;
        const clientY = e.clientY;
        this.longPress = createLongPressTracker(pointerId, clientX, clientY, e.pointerType, () => {
            if (this.oneFingerAborted || this.multi.multiActive) return;
            if (this.host.mode.kind === 'placing') {
                const aim = touchAimClientPoint(clientX, clientY, 'touch');
                this.cursor = aim;
                this.host.refreshPlacementPreview(aim.x, aim.y);
                this.host.confirmPlacement(true);
                this.touchPlaceCommitted = true;
                return;
            }
            // Arm one-finger pan; context fires on lift if the finger never dragged.
            this.touchPanArmed = true;
            this.pendingEmpty = null;
        });
    }

    private onPointerMove(e: PointerEvent): void {
        if (
            (e.pointerType === 'touch' || e.pointerType === 'pen') &&
            this.multi.pointers.has(e.pointerId)
        ) {
            const result = applyMultiTouchMove(this.multi, e.pointerId, e.clientX, e.clientY);
            if (result.kind === 'panZoom') {
                this.camera.panByScreenDelta(result.panDx, result.panDy);
                this.camera.pinchZoomAt(result.zoomFactor, result.screenX, result.screenY, this.canvas);
                e.preventDefault();
                return;
            }
        }

        const pointerType = this.pointerDown?.pointerType || e.pointerType || 'mouse';
        const aim = touchAimClientPoint(
            e.clientX,
            e.clientY,
            this.host.mode.kind === 'placing' ? pointerType : 'mouse'
        );
        this.cursor = this.host.mode.kind === 'placing' ? aim : { x: e.clientX, y: e.clientY };
        this.cursorOnMap = e.target === this.canvas;

        if (isOverCanvas(this.canvas, e.clientX, e.clientY)) {
            this.secondary.noteCanvasPoint(e.clientX, e.clientY);
        }

        if (this.camera.updatePanDrag(e.clientX, e.clientY)) {
            if (this.touchPanActive) e.preventDefault();
            return;
        }

        this.maybeStartRightPan(e.clientX, e.clientY);
        if (this.rightPanActive) return;

        if (this.oneFingerAborted || this.multi.multiActive) return;

        if (this.longPress && e.pointerId === this.longPress.pointerId) {
            noteLongPressMove(this.longPress, e.clientX, e.clientY);
        }

        if (this.maybeStartTouchPan(e)) return;

        if (this.host.mode.kind === 'placing') {
            this.host.refreshPlacementPreview(this.cursor.x, this.cursor.y);
            return;
        }

        if (this.host.mode.kind === 'attackMove') {
            if (this.cursorOnMap) {
                const world = this.toWorld(e.clientX, e.clientY);
                this.host.refreshAttackMovePreview(world.x, world.y);
            } else {
                this.host.clearAttackMovePreview();
            }
        }

        if (this.pointerDown && this.pointerDown.button === 0) {
            this.updateLasso(e.clientX, e.clientY);
        }
    }

    /** After long-press arm, drag past slop begins one-finger pan. */
    private maybeStartTouchPan(e: PointerEvent): boolean {
        if (!this.touchPanArmed || this.touchPanActive || !this.pointerDown) return false;
        if (e.pointerId !== this.pointerDown.pointerId) return false;
        const dx = e.clientX - this.pointerDown.x;
        const dy = e.clientY - this.pointerDown.y;
        if (Math.hypot(dx, dy) <= TOUCH_SLOP_PX) return false;
        this.touchPanActive = true;
        this.lassoActive = false;
        this.host.renderer.setLasso(null);
        this.camera.beginPanDrag(this.pointerDown.x, this.pointerDown.y);
        this.camera.updatePanDrag(e.clientX, e.clientY);
        e.preventDefault();
        return true;
    }

    private updateLasso(clientX: number, clientY: number): void {
        const down = this.pointerDown!;
        const dx = clientX - down.x;
        const dy = clientY - down.y;
        if (!this.lassoActive && Math.hypot(dx, dy) <= LASSO_THRESHOLD) return;
        this.lassoActive = true;
        cancelLongPress(this.longPress);
        this.longPress = null;
        this.host.renderer.setLasso(lassoScreenRect(this.canvas, down.x, down.y, clientX, clientY));
    }

    private onPointerUp(e: PointerEvent): void {
        if (e.pointerType === 'touch' || e.pointerType === 'pen') {
            const upResult = applyMultiTouchUp(this.multi, e.pointerId, performance.now());
            if (upResult.kind === 'twoFingerTap') {
                if (this.host.mode.kind === 'placing') {
                    this.host.cancelMode();
                }
                this.abortOneFingerGesture();
                return;
            }
            if (upResult.kind === 'continue' || this.multi.multiActive) {
                return;
            }
            if (this.oneFingerAborted) {
                this.oneFingerAborted = false;
                cancelLongPress(this.longPress);
                this.longPress = null;
                this.clearTouchPan();
                return;
            }
        }

        if (e.button === 1) {
            this.camera.endPanDrag();
            return;
        }

        if (this.finishRightPan(e.button)) return;

        const down = this.pointerDown;
        const longFired = this.longPress?.fired === true;
        const touchPanActive = this.touchPanActive;
        const touchPanArmed = this.touchPanArmed;
        cancelLongPress(this.longPress);
        this.longPress = null;
        this.clearTouchPan();

        this.pointerDown = null;
        this.host.renderer.setLasso(null);
        if (!down) return;
        if (
            (down.pointerType === 'touch' || down.pointerType === 'pen') &&
            down.pointerId !== e.pointerId
        ) {
            return;
        }

        const rect = this.canvas.getBoundingClientRect();
        if (down.x < rect.left || down.x > rect.right || down.y < rect.top || down.y > rect.bottom) {
            return;
        }

        const isSecondary =
            down.button === 2 || e.button === 2 || this.secondary.secondaryArmed;

        if (this.host.mode.kind === 'placing') {
            this.handlePlacingPointerUp(isSecondary, down, e.shiftKey, longFired);
            return;
        }

        if (touchPanActive) {
            // Long-press drag pan finished; do not select or issue context.
            return;
        }

        if (touchPanArmed && longFired) {
            // Hold without drag: context command (RMB equivalent).
            this.host.contextCommandAt(down.x, down.y, this.host.queueOrders);
            this.secondary.tryConsume();
            return;
        }

        if (isSecondary) {
            if (!this.secondary.suppressNextClick) {
                this.handleSecondary(e.clientX, e.clientY, this.effectiveQueue(e.shiftKey));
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

        this.handlePrimaryPointerUp(e, down.pointerType);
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
        down: { button: number; pointerType: string },
        shiftKey: boolean,
        longFired: boolean
    ): void {
        if (isSecondary) {
            this.secondary.tryConsume();
            this.host.cancelMode();
            return;
        }
        if (down.button !== 0) return;

        if (down.pointerType === 'touch' || down.pointerType === 'pen') {
            if (this.touchPlaceCommitted || longFired) {
                this.touchPlaceCommitted = false;
                return;
            }
            // Place on release; Chain / Shift keep placing.
            this.host.confirmPlacement(shiftKey || this.host.chainPlace);
            return;
        }

        this.host.confirmPlacement(shiftKey || this.host.chainPlace);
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
        this.host.issueAttackMoveCommand(world.x, world.y, this.host.queueOrders);
        this.host.setMode({ kind: 'normal' });
    }

    private handlePrimaryPointerUp(e: PointerEvent, pointerType: string): void {
        const world = this.toWorld(e.clientX, e.clientY);
        const slot = this.host.getLocalSlot();
        const state = this.host.getState();
        const selected = e.shiftKey ? undefined : this.host.selection;
        const picked = pickAt(state, world.x, world.y, slot, this.host.getVision(), selected);
        if (picked) {
            if (this.hasSelectedUnits() && slot !== null && isHostile(state, picked.owner, slot)) {
                // Touch double-tap hostile → context (same as primary attack, but queues via sticky).
                if (
                    pointerType === 'touch' &&
                    performance.now() - this.clickMemory.lastClickAt < DOUBLE_CLICK_MS &&
                    this.clickMemory.lastClickId === picked.id
                ) {
                    this.host.contextCommandAt(
                        e.clientX,
                        e.clientY,
                        this.effectiveQueue(e.shiftKey)
                    );
                    this.contextFromTouchDouble = true;
                    this.secondary.tryConsume();
                    return;
                }
                this.host.contextCommandAt(e.clientX, e.clientY, this.effectiveQueue(e.shiftKey));
                this.secondary.tryConsume();
                return;
            }
            this.clickSelectAt(e.clientX, e.clientY, e.shiftKey);
            return;
        }
        this.pendingEmpty = {
            clientX: e.clientX,
            clientY: e.clientY,
            shiftKey: e.shiftKey,
            pointerType
        };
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
