import type { StructureTypeId } from '$lib/game/constants/structureTypes';
import type { WarfrontAction } from '$lib/game/actions/types';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { validatePlacement } from '$lib/game/simulation/placement';
import type { VisionGrid } from '$lib/game/simulation/vision';
import { fitZoom, screenToWorld, zoomAt } from '$lib/client/camera/camera';
import {
    nextIdleEngineerId,
    nextIdleFactoryId,
    pickAt,
    pickInRect,
    pickSameTypeInView,
    selectedEngineers,
    splitSelection
} from '$lib/client/input/selection';
import type { WarfrontRenderer } from '$lib/renderer/WarfrontRenderer';

const LASSO_THRESHOLD = 5;
const DOUBLE_CLICK_MS = 350;
const PAN_SPEED = 900;
const GROUP_COUNT = 5;

export interface ControllerHooks {
    getState: () => WarfrontState;
    getVision: () => VisionGrid | null;
    getLocalSlot: () => number | null;
    canCommand: () => boolean;
    submit: (action: WarfrontAction) => void;
    onSelectionChange: (ids: Set<string>) => void;
}

type Mode = { kind: 'normal' } | { kind: 'attackMove' } | { kind: 'placing'; structureType: StructureTypeId };

/**
 * Map input: select / lasso / attack-move / place.
 *
 * Trackpads often cannot tell left from right-click (both arrive as button-0 + click).
 * Settled UX: with units selected, empty-ground click attack-moves; with a factory selected,
 * empty-ground click sets the rally; Escape (or double-click empty) deselects. Real mouse
 * right-click / contextmenu still runs the richer command path and must not steal HUD
 * right-clicks (factory auto-build).
 */
export class CommandController {
    selection = new Set<string>();
    mode: Mode = { kind: 'normal' };

    private renderer: WarfrontRenderer;
    private hooks: ControllerHooks;
    private canvas: HTMLCanvasElement;

    private pointerDown: { x: number; y: number; button: number } | null = null;
    private lassoActive = false;
    private panDrag: { x: number; y: number } | null = null;
    private lastClickAt = Number.NEGATIVE_INFINITY;
    private lastClickId: string | null = null;
    private cursor = { x: 0, y: 0 };
    private keys = new Set<string>();
    private groups = new Map<number, string[]>();
    private savedZoom: number | null = null;
    private rafId: number | null = null;
    private lastFrame = 0;
    private lastContextCommandAt = Number.NEGATIVE_INFINITY;
    /** Ignore the synthesized `click` that follows a real secondary order. */
    private suppressNextClick = false;
    /** Mouse button-2 seen this gesture (PointerEvents may still say button 0). */
    private secondaryArmed = false;
    /** Last map pointer — fallback when contextmenu coords miss the canvas. */
    private lastCanvasPoint = { x: 0, y: 0 };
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
        this.mode = { kind: 'placing', structureType };
        this.refreshPlacementPreview();
    }

    cancelMode(): void {
        this.mode = { kind: 'normal' };
        this.renderer.setPlacementPreview(null, 0, 0, false);
    }

    setAttackMoveMode(): void {
        if (this.selection.size > 0) this.mode = { kind: 'attackMove' };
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
        const slot = this.hooks.getLocalSlot();
        const id = nextIdleEngineerId(state, slot, this.selection);
        if (!id) return false;
        const unit = state.units[id];
        if (!unit) return false;
        this.selection = new Set([id]);
        this.emitSelection();
        this.renderer.camera.x = unit.x;
        this.renderer.camera.y = unit.y;
        return true;
    }

    /** Select the next idle factory and center the camera on it. Returns false if none free. */
    selectNextIdleFactory(): boolean {
        const state = this.hooks.getState();
        const slot = this.hooks.getLocalSlot();
        const id = nextIdleFactoryId(state, slot, this.selection);
        if (!id) return false;
        const structure = state.structures[id];
        if (!structure) return false;
        this.selection = new Set([id]);
        this.emitSelection();
        this.renderer.camera.x = structure.x;
        this.renderer.camera.y = structure.y;
        return true;
    }

    toggleOverview(): void {
        const state = this.hooks.getState();
        const camera = this.renderer.camera;
        const overviewZoom = fitZoom(state.arena.width, state.arena.height, this.renderer.viewWidth, this.renderer.viewHeight);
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

    private isOverCanvas(clientX: number, clientY: number): boolean {
        const rect = this.canvas.getBoundingClientRect();
        return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
    }

    private isHudTarget(target: EventTarget | null): boolean {
        if (typeof Element === 'undefined' || !(target instanceof Element)) return false;
        if (target === this.canvas || this.canvas.contains(target)) return false;
        return Boolean(target.closest('button, a, input, textarea, select, [role="button"], label'));
    }

    private isMapSecondary(e: Event, clientX: number, clientY: number): boolean {
        if (this.isHudTarget(e.target)) return false;
        if (this.isOverCanvas(clientX, clientY)) return true;
        const t = e.target;
        return t === this.canvas || (typeof Node !== 'undefined' && t instanceof Node && this.canvas.contains(t));
    }

    private hasSelectedUnits(): boolean {
        const state = this.hooks.getState();
        for (const id of this.selection) {
            if (state.units[id]) return true;
        }
        return false;
    }

    /** True when a structure is selected (needed so factory rally contextmenus are not dropped). */
    private hasSelectedStructures(): boolean {
        const state = this.hooks.getState();
        for (const id of this.selection) {
            if (state.structures[id]) return true;
        }
        return false;
    }

    private onMouseDown(e: MouseEvent): void {
        if (e.button !== 2 || !this.isMapSecondary(e, e.clientX, e.clientY)) return;
        this.secondaryArmed = true;
    }

    private onMouseUp(e: MouseEvent): void {
        if (e.button !== 2 || !this.isMapSecondary(e, e.clientX, e.clientY)) return;
        this.handleSecondary(e.clientX, e.clientY, e.shiftKey);
    }

    private onAuxClick(e: MouseEvent): void {
        if (e.button !== 2 || !this.isMapSecondary(e, e.clientX, e.clientY)) return;
        e.preventDefault();
        this.handleSecondary(e.clientX, e.clientY, e.shiftKey);
    }

    private onContextMenu(e: MouseEvent): void {
        // Structures count too: otherwise factory-only selection drops Mac/trackpad contextmenus
        // whose client coords miss the canvas (units already had this escape hatch).
        if (!this.isMapSecondary(e, e.clientX, e.clientY) && !this.hasSelectedUnits() && !this.hasSelectedStructures()) {
            return;
        }
        if (this.isHudTarget(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        this.handleSecondary(e.clientX, e.clientY, e.shiftKey);
    }

    private onClick(e: MouseEvent): void {
        if (!this.isOverCanvas(e.clientX, e.clientY)) return;

        if (this.suppressNextClick || this.secondaryArmed) {
            this.suppressNextClick = false;
            this.secondaryArmed = false;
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

        if (pending.shiftKey) {
            this.clearSelection();
            return;
        }

        if (this.hasSelectedUnits()) {
            const now = performance.now();
            if (now - this.lastEmptyMoveAt < DOUBLE_CLICK_MS) {
                this.clearSelection();
                return;
            }
            const world = this.toWorld(pending.clientX, pending.clientY);
            this.issueGroundCommand(world.x, world.y, false);
            this.lastEmptyMoveAt = now;
            return;
        }

        // Trackpads: primary click is the only reliable “command” gesture. With a factory
        // selected, empty ground sets rally (same role as attack-move for units).
        if (this.hasSelectedStructures()) {
            const now = performance.now();
            if (now - this.lastEmptyMoveAt < DOUBLE_CLICK_MS) {
                this.clearSelection();
                return;
            }
            this.issueRallyAt(pending.clientX, pending.clientY);
            this.lastEmptyMoveAt = now;
            return;
        }

        this.clickSelectAt(pending.clientX, pending.clientY, pending.shiftKey);
    }

    private handleSecondary(clientX: number, clientY: number, queue: boolean): void {
        this.pendingEmpty = null;
        this.suppressNextClick = true;
        this.secondaryArmed = false;

        const over = this.isOverCanvas(clientX, clientY);
        const x = over ? clientX : this.lastCanvasPoint.x;
        const y = over ? clientY : this.lastCanvasPoint.y;

        if (this.mode.kind === 'placing') {
            this.cancelMode();
            return;
        }
        this.contextCommandAt(x, y, queue);
    }

    private clearSelection(): void {
        this.selection.clear();
        this.emitSelection();
        this.mode = { kind: 'normal' };
        this.lastEmptyMoveAt = Number.NEGATIVE_INFINITY;
    }

    private onPointerDown(e: PointerEvent): void {
        this.canvas.focus?.();
        this.lastCanvasPoint = { x: e.clientX, y: e.clientY };
        this.pendingEmpty = null;
        this.suppressNextClick = false;

        if (e.button === 2 || (e.buttons & 2) !== 0) {
            this.secondaryArmed = true;
        }
        // Do not clear secondaryArmed on button-0: Mac mousedown(2) may already have armed it.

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
        if (this.isOverCanvas(e.clientX, e.clientY)) {
            this.lastCanvasPoint = { x: e.clientX, y: e.clientY };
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
        if (down.x < rect.left || down.x > rect.right || down.y < rect.top || down.y > rect.bottom) return;

        const button = down.button;
        const isSecondary = button === 2 || e.button === 2 || this.secondaryArmed;

        if (this.mode.kind === 'placing') {
            if (isSecondary) this.cancelMode();
            else if (button === 0) this.confirmPlacement(e.shiftKey);
            return;
        }

        if (isSecondary) {
            if (!this.suppressNextClick) this.handleSecondary(e.clientX, e.clientY, e.shiftKey);
            return;
        }

        if (button !== 0 || e.ctrlKey) return;

        if (this.lassoActive) {
            this.finishLasso(down, e.clientX, e.clientY, e.shiftKey);
            return;
        }

        if (this.mode.kind === 'attackMove') {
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
                this.mode = { kind: 'normal' };
                return;
            }
            this.issueGroundCommand(world.x, world.y, false);
            this.mode = { kind: 'normal' };
            return;
        }

        const world = this.toWorld(e.clientX, e.clientY);
        const slot = this.hooks.getLocalSlot();
        const picked = pickAt(this.hooks.getState(), world.x, world.y, slot, this.hooks.getVision());
        if (picked) {
            // With units selected, a hit on an enemy is an attack (same as right-click).
            // Trackpads often deliver this as button-0 + contextmenu; selecting first would
            // replace the army and make the follow-up attack command target with no owned units.
            if (this.hasSelectedUnits() && slot !== null && picked.owner !== slot) {
                this.contextCommandAt(e.clientX, e.clientY, e.shiftKey);
                return;
            }
            this.clickSelectAt(e.clientX, e.clientY, e.shiftKey);
            return;
        }
        this.pendingEmpty = { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey };
    }

    private finishLasso(down: { x: number; y: number }, clientX: number, clientY: number, shiftKey: boolean): void {
        const a = this.toWorld(down.x, down.y);
        const b = this.toWorld(clientX, clientY);
        const ids = pickInRect(this.hooks.getState(), a.x, a.y, b.x, b.y, this.hooks.getLocalSlot());
        if (!shiftKey) this.selection.clear();
        for (const id of ids) this.selection.add(id);
        this.emitSelection();
    }

    private clickSelectAt(clientX: number, clientY: number, shiftKey: boolean): void {
        const world = this.toWorld(clientX, clientY);
        const state = this.hooks.getState();
        const picked = pickAt(state, world.x, world.y, this.hooks.getLocalSlot(), this.hooks.getVision());

        const now = performance.now();
        const isDouble = picked && now - this.lastClickAt < DOUBLE_CLICK_MS && this.lastClickId === picked.id;
        this.lastClickAt = now;
        this.lastClickId = picked?.id ?? null;

        if (!picked) {
            if (!shiftKey) this.clearSelection();
            return;
        }

        if (isDouble && picked.kind === 'unit' && picked.owner === this.hooks.getLocalSlot()) {
            const camera = this.renderer.camera;
            const halfW = this.renderer.viewWidth / 2 / camera.zoom;
            const halfH = this.renderer.viewHeight / 2 / camera.zoom;
            const ids = pickSameTypeInView(
                state,
                picked.id,
                this.hooks.getLocalSlot(),
                camera.x - halfW,
                camera.y - halfH,
                camera.x + halfW,
                camera.y + halfH
            );
            this.selection = new Set(ids);
            this.emitSelection();
            return;
        }

        if (shiftKey) {
            if (this.selection.has(picked.id)) this.selection.delete(picked.id);
            else this.selection.add(picked.id);
        } else {
            this.selection = new Set([picked.id]);
        }
        this.emitSelection();
    }

    private contextCommandAt(clientX: number, clientY: number, queue: boolean): void {
        const now = performance.now();
        // contextmenu and pointerup(button 2) both fire for a mouse right-click; accept one.
        if (now - this.lastContextCommandAt < 50) return;
        this.lastContextCommandAt = now;
        if (!this.hooks.canCommand()) return;
        const world = this.toWorld(clientX, clientY);
        const state = this.hooks.getState();
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;

        const { unitIds, structureIds } = splitSelection(state, this.selection);

        if (unitIds.length === 0 && structureIds.length > 0) {
            this.issueRallyAt(clientX, clientY);
            return;
        }
        if (unitIds.length === 0) return;

        const picked = pickAt(state, world.x, world.y, slot, this.hooks.getVision());

        if (picked && picked.owner !== slot) {
            const target = state.units[picked.id] ?? state.structures[picked.id];
            this.hooks.submit({
                type: 'command',
                slotIndex: slot,
                unitIds,
                order: { kind: 'attack', x: target?.x ?? world.x, y: target?.y ?? world.y, targetId: picked.id },
                queue
            });
            this.mode = { kind: 'normal' };
            return;
        }

        if (picked && picked.kind === 'structure' && picked.owner === slot) {
            const engineers = selectedEngineers(state, unitIds);
            if (engineers.length > 0) {
                const target = state.structures[picked.id]!;
                const kind = target.buildProgress < 1 ? 'build' : 'assist';
                this.hooks.submit({
                    type: 'command',
                    slotIndex: slot,
                    unitIds: engineers,
                    order: { kind, x: target.x, y: target.y, targetId: picked.id },
                    queue
                });
                this.mode = { kind: 'normal' };
                return;
            }
        }

        this.issueGroundCommand(world.x, world.y, queue);
        this.mode = { kind: 'normal' };
    }

    private issueRallyAt(clientX: number, clientY: number): void {
        if (!this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        const world = this.toWorld(clientX, clientY);
        const state = this.hooks.getState();
        const { unitIds, structureIds } = splitSelection(state, this.selection);
        if (unitIds.length > 0 || structureIds.length === 0) return;
        for (const id of structureIds) {
            const s = state.structures[id];
            if (s && s.owner === slot) {
                this.hooks.submit({ type: 'setRally', slotIndex: slot, structureId: id, x: world.x, y: world.y });
            }
        }
        this.renderer.setSelection(this.selection);
    }

    private issueGroundCommand(x: number, y: number, queue: boolean): void {
        if (!this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        const { unitIds } = splitSelection(this.hooks.getState(), this.selection);
        if (unitIds.length === 0) return;
        this.hooks.submit({ type: 'command', slotIndex: slot, unitIds, order: { kind: 'attackMove', x, y }, queue });
    }

    private refreshPlacementPreview(): void {
        if (this.mode.kind !== 'placing') return;
        const world = this.toWorld(this.cursor.x, this.cursor.y);
        const placement = validatePlacement(this.hooks.getState(), this.mode.structureType, world.x, world.y);
        this.renderer.setPlacementPreview(this.mode.structureType, placement.x, placement.y, placement.ok);
    }

    private confirmPlacement(keepPlacing: boolean): void {
        if (this.mode.kind !== 'placing' || !this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        const world = this.toWorld(this.cursor.x, this.cursor.y);
        const state = this.hooks.getState();
        const placement = validatePlacement(state, this.mode.structureType, world.x, world.y);
        if (!placement.ok) return;

        const { unitIds } = splitSelection(state, this.selection);
        const builders = selectedEngineers(state, unitIds);
        this.hooks.submit({
            type: 'placeStructure',
            slotIndex: slot,
            structureType: this.mode.structureType,
            x: placement.x,
            y: placement.y,
            builderIds: builders,
            queue: keepPlacing
        });
        if (!keepPlacing) this.cancelMode();
    }

    private onWheel(e: WheelEvent): void {
        e.preventDefault();
        const isZoomGesture =
            e.ctrlKey || e.metaKey || e.deltaMode === WheelEvent.DOM_DELTA_LINE || e.deltaMode === WheelEvent.DOM_DELTA_PAGE;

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
            const group = Number(key);
            if (e.ctrlKey || e.metaKey) {
                const { unitIds } = splitSelection(this.hooks.getState(), this.selection);
                this.groups.set(group, unitIds);
                e.preventDefault();
            } else {
                const ids = this.groups.get(group) ?? [];
                const state = this.hooks.getState();
                this.selection = new Set(ids.filter(id => state.units[id]));
                this.emitSelection();
            }
            return;
        }

        switch (key) {
            case 'a':
                this.setAttackMoveMode();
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
            case 'w':
                this.keys.add(key);
                e.preventDefault();
                break;
            default:
                this.keys.add(key);
        }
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
        const speed = (PAN_SPEED * dtSec) / camera.zoom;
        let dx = 0;
        let dy = 0;
        if (this.keys.has('arrowleft')) dx -= 1;
        if (this.keys.has('arrowright')) dx += 1;
        if (this.keys.has('arrowup')) dy -= 1;
        if (this.keys.has('arrowdown')) dy += 1;
        if (dx !== 0 || dy !== 0) {
            camera.x += dx * speed;
            camera.y += dy * speed;
        }
    }
}
