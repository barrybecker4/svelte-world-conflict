import type { StructureTypeId } from '$lib/game/constants/structureTypes';
import type { WarfrontAction } from '$lib/game/actions/types';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { validatePlacement } from '$lib/game/simulation/placement';
import type { VisionGrid } from '$lib/game/simulation/vision';
import { fitZoom, screenToWorld, zoomAt } from '$lib/client/camera/camera';
import { pickAt, pickInRect, pickSameTypeInView, selectedEngineers, splitSelection } from '$lib/client/input/selection';
import type { WarfrontRenderer } from '$lib/renderer/WarfrontRenderer';

const LASSO_THRESHOLD = 5;
const DOUBLE_CLICK_MS = 350;
const PAN_SPEED = 900;
const GROUP_COUNT = 5;
/**
 * Mac trackpad secondary-click often fires `click` before `contextmenu`.
 * Delay empty-ground clear so a late contextmenu can cancel the deselect.
 */
const EMPTY_CLEAR_DELAY_MS = 250;

export interface ControllerHooks {
    getState: () => WarfrontState;
    getVision: () => VisionGrid | null;
    getLocalSlot: () => number | null;
    canCommand: () => boolean;
    submit: (action: WarfrontAction) => void;
    onSelectionChange: (ids: Set<string>) => void;
}

type Mode = { kind: 'normal' } | { kind: 'attackMove' } | { kind: 'placing'; structureType: StructureTypeId };

export class CommandController {
    selection = new Set<string>();
    mode: Mode = { kind: 'normal' };

    private renderer: WarfrontRenderer;
    private hooks: ControllerHooks;
    private canvas: HTMLCanvasElement;

    private pointerDown: { x: number; y: number; button: number } | null = null;
    private lassoActive = false;
    private panDrag: { x: number; y: number } | null = null;
    private lastClickAt = 0;
    private lastClickId: string | null = null;
    private cursor = { x: 0, y: 0 };
    private keys = new Set<string>();
    private groups = new Map<number, string[]>();
    private savedZoom: number | null = null;
    private rafId: number | null = null;
    private lastFrame = 0;
    private lastContextCommandAt = 0;
    /** True after a secondary order this gesture; suppresses a following synthesized `click` clear. */
    private suppressNextClick = false;
    /** Selection at pointerdown — restored if a late secondary arrives after a mistaken clear. */
    private gestureSelection: string[] | null = null;
    /** True when this gesture used the secondary button (trackpad two-finger / mouse right). */
    private secondaryPointerDown = false;
    private secondaryArmedAt = 0;
    /** Last pointer position over the canvas — used when contextmenu coords are unreliable. */
    private lastCanvasPoint = { x: 0, y: 0, at: 0 };
    /** Empty-ground primary awaiting the `click` event (right-click must not clear). */
    private pendingEmptyClick: { clientX: number; clientY: number; shiftKey: boolean } | null = null;
    private emptyClearTimer: ReturnType<typeof setTimeout> | null = null;
    /** MouseEvent button 0 seen this gesture (confident left-click). */
    private sawPrimaryMouse = false;
    /** MouseEvent button 2 or contextmenu seen this gesture. */
    private sawSecondaryMouse = false;
    /** Last empty-ground attack-move from click (for double-click deselect in move mode). */
    private lastEmptyMoveAt = 0;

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
        this.cancelEmptyClear();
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
        this.issueGroundCommand(x, y, 'attackMove', queue);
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
        const on = <K extends keyof HTMLElementEventMap>(
            target: HTMLElement | Window | Document,
            type: K | string,
            fn: (e: never) => void,
            options?: AddEventListenerOptions
        ) => {
            target.addEventListener(type as string, fn as EventListener, options);
            this.detachFns.push(() => target.removeEventListener(type as string, fn as EventListener, options));
        };

        // Map contextmenu: window capture so we still see it if the target isn't the canvas,
        // but only when the pointer is over the canvas (HUD right-click must pass through).
        on(window, 'contextmenu', (e: MouseEvent) => this.onWindowContextMenu(e), { capture: true });
        on(this.canvas, 'contextmenu', (e: MouseEvent) => this.onContextMenu(e));
        on(this.canvas, 'click', (e: MouseEvent) => this.onClick(e));
        on(window, 'auxclick', (e: MouseEvent) => this.onAuxClick(e), { capture: true });
        // Mac trackpads often report button 2 on mouse events while PointerEvents say button 0.
        on(window, 'mousedown', (e: MouseEvent) => this.onMouseDown(e), { capture: true });
        on(window, 'mouseup', (e: MouseEvent) => this.onMouseUp(e), { capture: true });
        on(this.canvas, 'pointerdown', (e: PointerEvent) => this.onPointerDown(e));
        on(window, 'pointermove', (e: PointerEvent) => this.onPointerMove(e));
        on(window, 'pointerup', (e: PointerEvent) => this.onPointerUp(e));
        on(this.canvas, 'wheel', (e: WheelEvent) => this.onWheel(e), { passive: false });
        on(window, 'keydown', (e: KeyboardEvent) => this.onKeyDown(e));
        on(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase()));
        on(window, 'blur', () => this.keys.clear());
    }

    private cancelEmptyClear(): void {
        this.pendingEmptyClick = null;
        if (this.emptyClearTimer !== null) {
            clearTimeout(this.emptyClearTimer);
            this.emptyClearTimer = null;
        }
    }

    private scheduleEmptyClear(pending: { clientX: number; clientY: number; shiftKey: boolean }): void {
        this.pendingEmptyClick = pending;
        if (this.emptyClearTimer !== null) clearTimeout(this.emptyClearTimer);
        // When units were selected at gesture start, wait for a possible late contextmenu.
        const delay = (this.gestureSelection?.length ?? 0) > 0 ? EMPTY_CLEAR_DELAY_MS : 0;
        this.emptyClearTimer = setTimeout(() => {
            this.emptyClearTimer = null;
            if (this.suppressNextClick || this.isSecondaryArmed()) {
                this.suppressNextClick = false;
                this.pendingEmptyClick = null;
                this.clearSecondaryArm();
                return;
            }
            const p = this.pendingEmptyClick;
            this.pendingEmptyClick = null;
            if (p) this.clickSelectAt(p.clientX, p.clientY, p.shiftKey);
        }, delay);
    }

    private isOverCanvas(clientX: number, clientY: number): boolean {
        const rect = this.canvas.getBoundingClientRect();
        return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
    }

    /** Map orders only — never steal HUD / panel secondary clicks. */
    private isMapSecondaryEvent(e: Event, clientX: number, clientY: number): boolean {
        if (this.isOverCanvas(clientX, clientY)) return true;
        const t = e.target;
        return t === this.canvas || (typeof Node !== 'undefined' && t instanceof Node && this.canvas.contains(t));
    }

    private armSecondary(): void {
        this.secondaryPointerDown = true;
        this.secondaryArmedAt = performance.now();
    }

    private isSecondaryArmed(): boolean {
        return this.secondaryPointerDown && performance.now() - this.secondaryArmedAt < 800;
    }

    private clearSecondaryArm(): void {
        this.secondaryPointerDown = false;
    }

    private onMouseDown(e: MouseEvent): void {
        if (e.button === 0) {
            if (this.isOverCanvas(e.clientX, e.clientY)) this.sawPrimaryMouse = true;
            return;
        }
        if (e.button !== 2) return;
        if (!this.isMapSecondaryEvent(e, e.clientX, e.clientY)) return;
        this.sawSecondaryMouse = true;
        this.armSecondary();
        if (this.gestureSelection === null) this.gestureSelection = [...this.selection];
    }

    private onMouseUp(e: MouseEvent): void {
        if (e.button !== 2) return;
        if (!this.isMapSecondaryEvent(e, e.clientX, e.clientY)) return;
        this.handleSecondaryClick(e.clientX, e.clientY, e.shiftKey);
    }

    private onAuxClick(e: MouseEvent): void {
        if (e.button !== 2) return;
        if (!this.isMapSecondaryEvent(e, e.clientX, e.clientY)) return;
        e.preventDefault();
        this.handleSecondaryClick(e.clientX, e.clientY, e.shiftKey);
    }

    private isHudEventTarget(target: EventTarget | null): boolean {
        // Node vitest has no DOM Element; treat non-Elements as non-HUD.
        if (typeof Element === 'undefined' || !(target instanceof Element)) return false;
        if (target === this.canvas || this.canvas.contains(target)) return false;
        return Boolean(target.closest('button, a, input, textarea, select, [role="button"], label'));
    }

    private hasCommandableUnits(ids: Iterable<string> = this.selection): boolean {
        const state = this.hooks.getState();
        for (const id of ids) {
            if (state.units[id]) return true;
        }
        return false;
    }

    private onWindowContextMenu(e: MouseEvent): void {
        // Never steal HUD right-clicks (factory auto-build, etc.).
        if (this.isHudEventTarget(e.target)) return;
        const over = this.isOverCanvas(e.clientX, e.clientY);
        const recentMap =
            this.hasCommandableUnits() ||
            this.hasCommandableUnits(this.gestureSelection ?? []) ||
            performance.now() - this.lastCanvasPoint.at < 2000;
        // Accept map orders even when contextmenu coords miss the canvas (Mac quirk),
        // as long as this wasn't a HUD target and we recently used the map.
        if (!over && !recentMap) return;
        this.onContextMenu(e);
    }

    private onContextMenu(e: MouseEvent): void {
        e.preventDefault();
        e.stopPropagation();
        this.handleSecondaryClick(e.clientX, e.clientY, e.shiftKey);
    }

    private onClick(e: MouseEvent): void {
        if (!this.isOverCanvas(e.clientX, e.clientY)) return;

        // Trackpad secondary synthesizes click after contextmenu — never clear then.
        if (this.suppressNextClick || this.isSecondaryArmed() || this.sawSecondaryMouse) {
            this.suppressNextClick = false;
            this.cancelEmptyClear();
            this.clearSecondaryArm();
            return;
        }

        // Some browsers report secondary as click with button 2.
        if (e.button === 2) {
            this.handleSecondaryClick(e.clientX, e.clientY, e.shiftKey);
            return;
        }

        // Empty-ground click armed by pointerup. Trailing click after lasso has no pending.
        const pending = this.pendingEmptyClick;
        if (!pending) return;

        if (pending.shiftKey) {
            this.cancelEmptyClear();
            this.selection.clear();
            this.emitSelection();
            this.lastEmptyMoveAt = 0;
            return;
        }

        const unitsSelected =
            this.hasCommandableUnits() || this.hasCommandableUnits(this.gestureSelection ?? []);

        // Trackpads often cannot tell left from right-click. With units selected, empty-ground
        // click attack-moves; Escape (or double-click empty) deselects. Real button-2 /
        // contextmenu still issues the richer ground command path.
        if (unitsSelected) {
            const now = performance.now();
            if (now - this.lastEmptyMoveAt < DOUBLE_CLICK_MS) {
                this.cancelEmptyClear();
                this.selection.clear();
                this.emitSelection();
                this.lastEmptyMoveAt = 0;
                return;
            }
            this.cancelEmptyClear();
            this.restoreGestureSelectionIfNeeded();
            const world = this.toWorld(pending.clientX, pending.clientY);
            this.issueGroundCommand(world.x, world.y, 'attackMove', false);
            this.lastEmptyMoveAt = now;
            this.suppressNextClick = true;
            return;
        }

        this.scheduleEmptyClear(pending);
    }

    private handleSecondaryClick(clientX: number, clientY: number, queue: boolean): void {
        this.cancelEmptyClear();
        this.suppressNextClick = true;
        this.sawSecondaryMouse = true;
        this.armSecondary();
        this.restoreGestureSelectionIfNeeded();

        const x = this.isOverCanvas(clientX, clientY) ? clientX : this.lastCanvasPoint.x;
        const y = this.isOverCanvas(clientX, clientY) ? clientY : this.lastCanvasPoint.y;

        if (this.mode.kind === 'placing') {
            this.cancelMode();
            this.clearSecondaryArm();
            return;
        }
        this.contextCommandAt(x, y, queue);
        // Drop arm after issuing so the next left-click clear is not treated as secondary.
        this.clearSecondaryArm();
    }

    private restoreGestureSelectionIfNeeded(): void {
        if (this.selection.size > 0 || !this.gestureSelection || this.gestureSelection.length === 0) return;
        this.selection = new Set(this.gestureSelection);
        this.emitSelection();
    }

    private onPointerDown(e: PointerEvent): void {
        this.canvas.focus?.();
        this.gestureSelection = [...this.selection];
        this.lastCanvasPoint = { x: e.clientX, y: e.clientY, at: performance.now() };
        this.cancelEmptyClear();
        this.sawPrimaryMouse = false;
        this.sawSecondaryMouse = false;

        if (e.button === 2 || (e.buttons & 2) !== 0) {
            this.sawSecondaryMouse = true;
            this.armSecondary();
            this.suppressNextClick = false;
        } else if (e.button === 0) {
            // Fresh primary: drop stale secondary unless mousedown(2) just armed this gesture.
            if ((e.buttons & 2) === 0 && performance.now() - this.secondaryArmedAt > 40) {
                this.clearSecondaryArm();
            }
            this.suppressNextClick = false;
        }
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
            this.lastCanvasPoint = { x: e.clientX, y: e.clientY, at: performance.now() };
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

        // Ignore pointer-ups that started outside the canvas.
        const rect = this.canvas.getBoundingClientRect();
        if (down.x < rect.left || down.x > rect.right || down.y < rect.top || down.y > rect.bottom) return;

        const button = down.button;
        const isSecondary =
            button === 2 || e.button === 2 || this.isSecondaryArmed() || this.suppressNextClick || e.ctrlKey;

        if (this.mode.kind === 'placing') {
            if (isSecondary) {
                this.cancelMode();
                this.suppressNextClick = false;
                this.clearSecondaryArm();
            } else if (button === 0) {
                this.confirmPlacement(e.shiftKey);
            }
            return;
        }

        if (isSecondary && !e.ctrlKey) {
            if (!this.suppressNextClick && (button === 2 || e.button === 2 || this.isSecondaryArmed())) {
                this.handleSecondaryClick(e.clientX, e.clientY, e.shiftKey);
            } else {
                this.cancelEmptyClear();
            }
            this.clearSecondaryArm();
            return;
        }

        if (button !== 0) return;

        // Ctrl-click: contextmenu follows — do not select/clear on pointerup.
        if (e.ctrlKey) {
            this.cancelEmptyClear();
            return;
        }

        if (this.lassoActive) {
            this.finishLasso(down, e.clientX, e.clientY, e.shiftKey);
            return;
        }

        if (this.mode.kind === 'attackMove') {
            if (e.shiftKey) {
                this.selection.clear();
                this.emitSelection();
                this.mode = { kind: 'normal' };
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
            this.issueGroundCommand(world.x, world.y, 'attackMove', false);
            this.mode = { kind: 'normal' };
            return;
        }

        // Hit a unit/structure: select immediately. Empty ground: wait for `click` so a
        // misreported trackpad secondary (contextmenu next) cannot clear the selection.
        const world = this.toWorld(e.clientX, e.clientY);
        const picked = pickAt(
            this.hooks.getState(),
            world.x,
            world.y,
            this.hooks.getLocalSlot(),
            this.hooks.getVision()
        );
        if (picked) {
            this.clickSelectAt(e.clientX, e.clientY, e.shiftKey);
            return;
        }
        this.pendingEmptyClick = { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey };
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
            if (!shiftKey) {
                this.selection.clear();
                this.emitSelection();
            }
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

        // Factory selected (no units): right click sets the rally point.
        if (unitIds.length === 0 && structureIds.length > 0) {
            for (const id of structureIds) {
                const s = state.structures[id];
                if (s && s.owner === slot) {
                    this.hooks.submit({ type: 'setRally', slotIndex: slot, structureId: id, x: world.x, y: world.y });
                }
            }
            this.renderer.setSelection(this.selection);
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

        // Default ground order is attack-move; without Shift this replaces any prior orders.
        this.issueGroundCommand(world.x, world.y, 'attackMove', queue);
        this.mode = { kind: 'normal' };
    }

    private issueGroundCommand(x: number, y: number, kind: 'move' | 'attackMove', queue: boolean): void {
        if (!this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        const { unitIds } = splitSelection(this.hooks.getState(), this.selection);
        if (unitIds.length === 0) return;
        this.hooks.submit({ type: 'command', slotIndex: slot, unitIds, order: { kind, x, y }, queue });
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
        // Mac pinch-to-zoom synthesizes wheel + ctrlKey; mouse wheels use line/page deltas.
        // Two-finger trackpad scroll uses pixel deltas without ctrl — pan instead of zoom.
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

        // Control groups.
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
                if (this.mode.kind === 'placing') {
                    this.cancelMode();
                } else {
                    this.cancelEmptyClear();
                    this.selection.clear();
                    this.emitSelection();
                    this.mode = { kind: 'normal' };
                }
                break;
            case 'f':
                this.centerOnHome();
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
