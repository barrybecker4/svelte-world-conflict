import type { StructureTypeId } from '$lib/game/constants/structureTypes';
import type { WarfrontAction } from '$lib/game/actions/types';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { validatePlacement } from '$lib/game/simulation/placement';
import type { VisionGrid } from '$lib/game/simulation/vision';
import { fitZoom, screenToWorld, zoomAt } from '$lib/client/camera/camera';
import { panDeltaFromKeys } from '$lib/client/input/cameraPan';
import {
    buildContextCommand,
    buildGroundCommand,
    buildPlaceStructureAction,
    buildRallyActions
} from '$lib/client/input/commandIssuers';
import { recallGroup, saveGroup } from '$lib/client/input/controlGroups';
import { isHudTarget, isMapSecondary, isOverCanvas } from '$lib/client/input/mapHitTest';
import {
    applyClickSelect,
    applyLassoSelect,
    emptyGroundIntent,
    type ClickSelectMemory
} from '$lib/client/input/pointerSelection';
import { SecondaryGesture } from '$lib/client/input/secondaryGesture';
import {
    nextIdleEngineerId,
    nextIdleFactoryId,
    pickAllMobileUnits,
    pickAt,
    splitSelection
} from '$lib/client/input/selection';
import type { WarfrontRenderer } from '$lib/renderer/WarfrontRenderer';

const LASSO_THRESHOLD = 5;
const GROUP_COUNT = 5;

export interface ControllerHooks {
    getState: () => WarfrontState;
    getVision: () => VisionGrid | null;
    getLocalSlot: () => number | null;
    canCommand: () => boolean;
    submit: (action: WarfrontAction) => void;
    onSelectionChange: (ids: Set<string>) => void;
    /** Fired whenever controller mode changes (placement / attack-move / normal). */
    onModeChange?: (mode: ControllerMode) => void;
}

export type ControllerMode =
    | { kind: 'normal' }
    | { kind: 'attackMove' }
    | { kind: 'placing'; structureType: StructureTypeId };

/**
 * Map input: select / lasso / attack-move / place.
 *
 * Trackpads often cannot tell left from right-click (both arrive as button-0 + click).
 * Settled UX: with units selected, empty-ground click attack-moves; with a factory selected,
 * empty-ground click sets the rally; Escape (or double-click empty) deselects. Double-click a
 * unit to select all on-screen of that type; Ctrl/Cmd+A selects all mobile units. Real mouse
 * right-click / contextmenu still runs the richer command path and must not steal HUD
 * right-clicks (factory auto-build).
 */
export class CommandController {
    selection = new Set<string>();
    mode: ControllerMode = { kind: 'normal' };

    private renderer: WarfrontRenderer;
    private hooks: ControllerHooks;
    private canvas: HTMLCanvasElement;

    private pointerDown: { x: number; y: number; button: number } | null = null;
    private lassoActive = false;
    private panDrag: { x: number; y: number } | null = null;
    private clickMemory: ClickSelectMemory = {
        lastClickAt: Number.NEGATIVE_INFINITY,
        lastClickId: null,
        lastClickUnitType: null
    };
    private cursor = { x: 0, y: 0 };
    private keys = new Set<string>();
    private groups = new Map<number, string[]>();
    private savedZoom: number | null = null;
    private rafId: number | null = null;
    private lastFrame = 0;
    private secondary = new SecondaryGesture();
    /** Empty-ground pointerup waiting for the following `click`. */
    private pendingEmpty: { clientX: number; clientY: number; shiftKey: boolean } | null = null;
    /** For double-click-empty deselect after an attack-move click. */
    private lastEmptyMoveAt = Number.NEGATIVE_INFINITY;

    private detachFns: Array<() => void> = [];

    constructor(renderer: WarfrontRenderer, hooks: ControllerHooks) {
        this.renderer = renderer;
        this.hooks = hooks;
        this.canvas = renderer.app.canvas;
        this.canvas.style.touchAction = 'none';
        this.canvas.style.userSelect = 'none';
        this.attach();
        this.lastFrame = performance.now();
        const loop = (now: number) => {
            this.updateCameraPan((now - this.lastFrame) / 1000);
            this.lastFrame = now;
            this.rafId = requestAnimationFrame(loop);
        };
        this.rafId = requestAnimationFrame(loop);
    }

    destroy(): void {
        if (this.rafId !== null) cancelAnimationFrame(this.rafId);
        this.pendingEmpty = null;
        for (const detach of this.detachFns) detach();
    }

    startPlacing(structureType: StructureTypeId): void {
        this.setMode({ kind: 'placing', structureType });
        this.refreshPlacementPreview();
    }

    cancelMode(): void {
        this.setMode({ kind: 'normal' });
        this.renderer.setPlacementPreview(null, 0, 0, false);
    }

    setAttackMoveMode(): void {
        if (this.selection.size > 0) this.setMode({ kind: 'attackMove' });
    }

    private setMode(mode: ControllerMode): void {
        this.mode = mode;
        this.hooks.onModeChange?.(mode);
    }

    stopSelected(): void {
        const { unitIds } = splitSelection(this.hooks.getState(), this.selection);
        const slot = this.hooks.getLocalSlot();
        if (unitIds.length > 0 && slot !== null) {
            this.hooks.submit({ type: 'stop', slotIndex: slot, unitIds });
        }
    }

    /** Prune dead entities from the selection; call after every authoritative update. */
    refreshSelection(): void {
        const state = this.hooks.getState();
        let changed = false;
        for (const id of this.selection) {
            if (!state.units[id] && !state.structures[id]) {
                this.selection.delete(id);
                changed = true;
            }
        }
        if (changed) this.emitSelection();
    }

    centerOnHome(): void {
        const state = this.hooks.getState();
        const slot = this.hooks.getLocalSlot();
        for (const id of Object.keys(state.structures)) {
            const s = state.structures[id]!;
            if (s.type === 'hq' && s.owner === slot) {
                this.renderer.camera.x = s.x;
                this.renderer.camera.y = s.y;
                return;
            }
        }
    }

    /** Select the next idle engineer and center the camera on it. Returns false if none free. */
    selectNextIdleEngineer(): boolean {
        const state = this.hooks.getState();
        const id = nextIdleEngineerId(state, this.hooks.getLocalSlot(), this.selection);
        const unit = id ? state.units[id] : undefined;
        if (!unit) return false;
        return this.selectAndCenter(id!, unit.x, unit.y);
    }

    /** Select the next idle factory and center the camera on it. Returns false if none free. */
    selectNextIdleFactory(): boolean {
        const state = this.hooks.getState();
        const id = nextIdleFactoryId(state, this.hooks.getLocalSlot(), this.selection);
        const structure = id ? state.structures[id] : undefined;
        if (!structure) return false;
        return this.selectAndCenter(id!, structure.x, structure.y);
    }

    private selectAndCenter(id: string, x: number, y: number): boolean {
        this.selection = new Set([id]);
        this.emitSelection();
        this.renderer.camera.x = x;
        this.renderer.camera.y = y;
        return true;
    }

    toggleOverview(): void {
        const state = this.hooks.getState();
        const camera = this.renderer.camera;
        const overviewZoom = fitZoom(
            state.arena.width,
            state.arena.height,
            this.renderer.viewWidth,
            this.renderer.viewHeight
        );
        if (this.savedZoom === null || camera.zoom > overviewZoom * 1.05) {
            this.savedZoom = camera.zoom;
            camera.zoom = overviewZoom;
            camera.x = state.arena.width / 2;
            camera.y = state.arena.height / 2;
        } else {
            camera.zoom = this.savedZoom;
            this.savedZoom = null;
        }
    }

    moveCameraTo(x: number, y: number): void {
        this.renderer.camera.x = x;
        this.renderer.camera.y = y;
    }

    /** Right-click-style command issued from the minimap. */
    commandAtWorld(x: number, y: number, queue: boolean): void {
        this.issueGroundCommand(x, y, queue);
    }

    private emitSelection(): void {
        this.renderer.setSelection(this.selection);
        this.hooks.onSelectionChange(new Set(this.selection));
    }

    private toWorld(clientX: number, clientY: number): { x: number; y: number } {
        const rect = this.canvas.getBoundingClientRect();
        return screenToWorld(
            this.renderer.camera,
            clientX - rect.left,
            clientY - rect.top,
            this.renderer.viewWidth,
            this.renderer.viewHeight
        );
    }

    private attach(): void {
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
        on(this.canvas, 'wheel', e => this.onWheel(e as WheelEvent), { passive: false });
        on(window, 'keydown', e => this.onKeyDown(e as KeyboardEvent));
        on(window, 'keyup', e => this.keys.delete((e as KeyboardEvent).key.toLowerCase()));
        on(window, 'blur', () => this.keys.clear());
    }

    private hasSelectedUnits(): boolean {
        return splitSelection(this.hooks.getState(), this.selection).unitIds.length > 0;
    }

    private hasSelectedStructures(): boolean {
        return splitSelection(this.hooks.getState(), this.selection).structureIds.length > 0;
    }

    private onMouseDown(e: MouseEvent): void {
        if (e.button !== 2 || !isMapSecondary(this.canvas, e, e.clientX, e.clientY)) return;
        this.secondary.armSecondary();
    }

    private onMouseUp(e: MouseEvent): void {
        if (e.button !== 2 || !isMapSecondary(this.canvas, e, e.clientX, e.clientY)) return;
        this.handleSecondary(e.clientX, e.clientY, e.shiftKey);
    }

    private onAuxClick(e: MouseEvent): void {
        if (e.button !== 2 || !isMapSecondary(this.canvas, e, e.clientX, e.clientY)) return;
        e.preventDefault();
        this.handleSecondary(e.clientX, e.clientY, e.shiftKey);
    }

    private onContextMenu(e: MouseEvent): void {
        if (
            !isMapSecondary(this.canvas, e, e.clientX, e.clientY) &&
            !this.hasSelectedUnits() &&
            !this.hasSelectedStructures()
        ) {
            return;
        }
        if (isHudTarget(this.canvas, e.target)) return;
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
            this.hooks.getState(),
            this.selection,
            pending.shiftKey,
            now,
            this.lastEmptyMoveAt
        );
        if (intent.kind === 'clear') {
            this.clearSelection();
            return;
        }
        if (intent.kind === 'attackMove') {
            const world = this.toWorld(pending.clientX, pending.clientY);
            this.issueGroundCommand(world.x, world.y, false);
            this.lastEmptyMoveAt = now;
            return;
        }
        if (intent.kind === 'rally') {
            this.issueRallyAt(pending.clientX, pending.clientY);
            this.lastEmptyMoveAt = now;
            return;
        }
        this.clickSelectAt(pending.clientX, pending.clientY, pending.shiftKey);
    }

    private handleSecondary(clientX: number, clientY: number, queue: boolean): void {
        this.pendingEmpty = null;
        if (!this.secondary.tryConsume()) return;

        const { x, y } = this.secondary.resolveClientPoint(this.canvas, clientX, clientY);
        if (this.mode.kind === 'placing') {
            this.cancelMode();
            return;
        }
        this.contextCommandAt(x, y, queue);
    }

    private clearSelection(): void {
        this.selection.clear();
        this.emitSelection();
        this.setMode({ kind: 'normal' });
        this.lastEmptyMoveAt = Number.NEGATIVE_INFINITY;
    }

    private onPointerDown(e: PointerEvent): void {
        this.canvas.focus?.();
        this.secondary.noteCanvasPoint(e.clientX, e.clientY);
        this.pendingEmpty = null;
        this.secondary.onPointerDown(e.button === 2 || (e.buttons & 2) !== 0);

        if (e.button === 1) {
            e.preventDefault();
            this.panDrag = { x: e.clientX, y: e.clientY };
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

        if (this.panDrag) {
            const camera = this.renderer.camera;
            camera.x -= (e.clientX - this.panDrag.x) / camera.zoom;
            camera.y -= (e.clientY - this.panDrag.y) / camera.zoom;
            this.panDrag = { x: e.clientX, y: e.clientY };
            return;
        }

        if (this.mode.kind === 'placing') {
            this.refreshPlacementPreview();
            return;
        }

        if (this.pointerDown && this.pointerDown.button === 0) {
            const dx = e.clientX - this.pointerDown.x;
            const dy = e.clientY - this.pointerDown.y;
            if (this.lassoActive || Math.hypot(dx, dy) > LASSO_THRESHOLD) {
                this.lassoActive = true;
                const rect = this.canvas.getBoundingClientRect();
                this.renderer.setLasso({
                    x: Math.min(this.pointerDown.x, e.clientX) - rect.left,
                    y: Math.min(this.pointerDown.y, e.clientY) - rect.top,
                    w: Math.abs(dx),
                    h: Math.abs(dy)
                });
            }
        }
    }

    private onPointerUp(e: PointerEvent): void {
        if (e.button === 1) {
            this.panDrag = null;
            return;
        }
        const down = this.pointerDown;
        this.pointerDown = null;
        this.renderer.setLasso(null);
        if (!down) return;

        const rect = this.canvas.getBoundingClientRect();
        if (down.x < rect.left || down.x > rect.right || down.y < rect.top || down.y > rect.bottom) {
            return;
        }

        const button = down.button;
        const isSecondary = button === 2 || e.button === 2 || this.secondary.secondaryArmed;

        if (this.mode.kind === 'placing') {
            if (isSecondary) {
                this.secondary.tryConsume();
                this.cancelMode();
            } else if (button === 0) {
                this.confirmPlacement(e.shiftKey);
            }
            return;
        }

        if (isSecondary) {
            if (!this.secondary.suppressNextClick) {
                this.handleSecondary(e.clientX, e.clientY, e.shiftKey);
            }
            return;
        }

        if (button !== 0 || e.ctrlKey) return;

        if (this.lassoActive) {
            this.finishLasso(down, e.clientX, e.clientY, e.shiftKey);
            return;
        }

        if (this.mode.kind === 'attackMove') {
            this.handleAttackMovePointerUp(e);
            return;
        }

        this.handlePrimaryPointerUp(e);
    }

    private handleAttackMovePointerUp(e: PointerEvent): void {
        if (e.shiftKey) {
            this.clearSelection();
            return;
        }
        const world = this.toWorld(e.clientX, e.clientY);
        const state = this.hooks.getState();
        const slot = this.hooks.getLocalSlot();
        const picked = pickAt(state, world.x, world.y, slot, this.hooks.getVision());
        if (picked && picked.owner === slot) {
            this.clickSelectAt(e.clientX, e.clientY, false);
            this.setMode({ kind: 'normal' });
            return;
        }
        this.issueGroundCommand(world.x, world.y, false);
        this.setMode({ kind: 'normal' });
    }

    private handlePrimaryPointerUp(e: PointerEvent): void {
        const world = this.toWorld(e.clientX, e.clientY);
        const slot = this.hooks.getLocalSlot();
        const picked = pickAt(this.hooks.getState(), world.x, world.y, slot, this.hooks.getVision());
        if (picked) {
            if (this.hasSelectedUnits() && slot !== null && picked.owner !== slot) {
                this.contextCommandAt(e.clientX, e.clientY, e.shiftKey);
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
        this.selection = applyLassoSelect(
            this.hooks.getState(),
            this.selection,
            this.toWorld(down.x, down.y),
            this.toWorld(clientX, clientY),
            this.hooks.getLocalSlot(),
            shiftKey
        );
        this.emitSelection();
    }

    private clickSelectAt(clientX: number, clientY: number, shiftKey: boolean): void {
        const world = this.toWorld(clientX, clientY);
        const next = applyClickSelect(
            this.hooks.getState(),
            this.selection,
            world.x,
            world.y,
            this.hooks.getLocalSlot(),
            this.hooks.getVision(),
            shiftKey,
            performance.now(),
            this.clickMemory,
            this.renderer.camera,
            this.renderer.viewWidth,
            this.renderer.viewHeight
        );
        if (next.size === 0 && this.selection.size > 0 && !shiftKey) {
            this.clearSelection();
            return;
        }
        this.selection = next;
        this.emitSelection();
    }

    private selectAllMobileUnits(): void {
        const ids = pickAllMobileUnits(this.hooks.getState(), this.hooks.getLocalSlot());
        this.selection = new Set(ids);
        this.emitSelection();
    }

    private contextCommandAt(clientX: number, clientY: number, queue: boolean): void {
        if (!this.hooks.canCommand()) return;
        const world = this.toWorld(clientX, clientY);
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;

        const result = buildContextCommand(
            this.hooks.getState(),
            this.selection,
            slot,
            world.x,
            world.y,
            queue,
            this.hooks.getVision()
        );
        if (!result) return;
        if (result.kind === 'rally') {
            this.issueRallyAt(clientX, clientY);
            return;
        }
        this.hooks.submit(result.action);
        this.setMode({ kind: 'normal' });
    }

    private issueRallyAt(clientX: number, clientY: number): void {
        if (!this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        const world = this.toWorld(clientX, clientY);
        for (const action of buildRallyActions(
            this.hooks.getState(),
            this.selection,
            slot,
            world.x,
            world.y
        )) {
            this.hooks.submit(action);
        }
    }

    private issueGroundCommand(x: number, y: number, queue: boolean): void {
        if (!this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        const action = buildGroundCommand(this.hooks.getState(), this.selection, slot, x, y, queue);
        if (action) this.hooks.submit(action);
    }

    private refreshPlacementPreview(): void {
        if (this.mode.kind !== 'placing') return;
        const world = this.toWorld(this.cursor.x, this.cursor.y);
        const placement = validatePlacement(
            this.hooks.getState(),
            this.mode.structureType,
            world.x,
            world.y
        );
        this.renderer.setPlacementPreview(
            this.mode.structureType,
            placement.x,
            placement.y,
            placement.ok
        );
    }

    private confirmPlacement(keepPlacing: boolean): void {
        if (this.mode.kind !== 'placing' || !this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        const world = this.toWorld(this.cursor.x, this.cursor.y);
        const action = buildPlaceStructureAction(
            this.hooks.getState(),
            this.selection,
            slot,
            this.mode.structureType,
            world.x,
            world.y,
            keepPlacing
        );
        if (!action) return;
        this.hooks.submit(action);
        if (!keepPlacing) this.cancelMode();
    }

    private onWheel(e: WheelEvent): void {
        e.preventDefault();
        const isZoomGesture =
            e.ctrlKey ||
            e.metaKey ||
            e.deltaMode === WheelEvent.DOM_DELTA_LINE ||
            e.deltaMode === WheelEvent.DOM_DELTA_PAGE;

        if (isZoomGesture) {
            const rect = this.canvas.getBoundingClientRect();
            const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
            zoomAt(
                this.renderer.camera,
                factor,
                e.clientX - rect.left,
                e.clientY - rect.top,
                this.renderer.viewWidth,
                this.renderer.viewHeight
            );
            return;
        }

        const camera = this.renderer.camera;
        camera.x += e.deltaX / camera.zoom;
        camera.y += e.deltaY / camera.zoom;
    }

    private onKeyDown(e: KeyboardEvent): void {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (typeof e.key !== 'string') return;
        const key = e.key.toLowerCase();

        if (key >= '1' && key <= String(GROUP_COUNT)) {
            this.handleGroupHotkey(Number(key), e);
            return;
        }

        switch (key) {
            case 'a':
                if (e.ctrlKey || e.metaKey) {
                    this.selectAllMobileUnits();
                    e.preventDefault();
                } else {
                    this.setAttackMoveMode();
                }
                break;
            case 's':
                this.stopSelected();
                break;
            case 'escape':
                if (this.mode.kind === 'placing') this.cancelMode();
                else this.clearSelection();
                break;
            case 'f':
                this.centerOnHome();
                break;
            case 'e':
                this.selectNextIdleEngineer();
                break;
            case 'o':
            case ' ':
                this.toggleOverview();
                e.preventDefault();
                break;
            case '=':
            case '+':
                this.zoomCenter(1.2);
                break;
            case '-':
                this.zoomCenter(1 / 1.2);
                break;
            case 'arrowup':
            case 'arrowdown':
            case 'arrowleft':
            case 'arrowright':
                this.keys.add(key);
                e.preventDefault();
                break;
            default:
                this.keys.add(key);
        }
    }

    private handleGroupHotkey(group: number, e: KeyboardEvent): void {
        if (e.ctrlKey || e.metaKey) {
            const { unitIds } = splitSelection(this.hooks.getState(), this.selection);
            saveGroup(this.groups, group, unitIds);
            e.preventDefault();
            return;
        }
        this.selection = recallGroup(this.groups, group, this.hooks.getState());
        this.emitSelection();
    }

    private zoomCenter(factor: number): void {
        zoomAt(
            this.renderer.camera,
            factor,
            this.renderer.viewWidth / 2,
            this.renderer.viewHeight / 2,
            this.renderer.viewWidth,
            this.renderer.viewHeight
        );
    }

    private updateCameraPan(dtSec: number): void {
        const camera = this.renderer.camera;
        const { dx, dy } = panDeltaFromKeys(this.keys, dtSec, camera.zoom);
        if (dx !== 0 || dy !== 0) {
            camera.x += dx;
            camera.y += dy;
        }
    }
}
