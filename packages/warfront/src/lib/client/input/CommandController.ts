import type { StructureTypeId } from '#lib/game/constants/structureTypes.js';
import type { UnitTypeId } from '#lib/game/constants/unitTypes.js';
import type { ResearchProjectId } from '#lib/game/constants/researchProjects.js';
import { clientToWorld } from '#lib/client/input/pointer/clientToWorld.js';
import { CameraInput } from '#lib/client/input/camera/cameraInput.js';
import {
    buildAttackMoveCommand,
    buildContextCommand,
    buildGroundCommand,
    countReplacedBuildOrders,
    resolvePlaceStructure,
    buildRallyActions,
    isPlacementPreviewOk
} from '#lib/client/input/commands/commandIssuers.js';
import type { ControllerHooks, ControllerMode } from '#lib/client/input/controllerTypes.js';
import { recallGroup, saveGroup } from '#lib/client/input/commands/controlGroups.js';
import { handleMapKeyDown, type MapKeyboardActions } from '#lib/client/input/keyboard/keyboardBindings.js';
import { MapPointerRouter, type MapPointerHost } from '#lib/client/input/pointer/mapPointerRouter.js';
import { viewWorldBounds } from '#lib/client/input/pointer/pointerSelection.js';
import type { WarfrontAction } from '#lib/game/actions/types.js';
import {
    listIdleEngineers,
    nextIdleEngineerId,
    nextIdleFactoryId,
    pickAllMobileUnits,
    splitSelection
} from '#lib/client/input/selection/index.js';
import { worldToCol, worldToRow } from '#lib/game/maps/grid.js';
import { demolishSelection } from '#lib/game/ui/commandPanelModel.js';
import { previewOrderPath } from '#lib/game/ui/orderPathFeedback.js';
import { selectAllCombatNotice } from '#lib/game/ui/controlsReference.js';
import type { WarfrontRenderer } from '#lib/renderer/WarfrontRenderer.js';

export type { ControllerHooks, ControllerMode } from '#lib/client/input/controllerTypes.js';

/**
 * Map input orchestrator: selection, mode, and command issue.
 *
 * Pointer/mouse quirks live in {@link MapPointerRouter}; camera in {@link CameraInput};
 * hotkeys in {@link handleMapKeyDown}.
 */
/** How long a sent order hides a unit from the idle list while waiting for the server echo. */
const PENDING_ORDER_MS = 3000;

/** Fraction of the view kept as an edge margin when deciding whether to pan to an entity. */
const REVEAL_MARGIN = 0.12;

function isWellInView(renderer: WarfrontRenderer, x: number, y: number): boolean {
    const b = viewWorldBounds(renderer.camera, renderer.viewWidth, renderer.viewHeight);
    const mx = (b.maxX - b.minX) * REVEAL_MARGIN;
    const my = (b.maxY - b.minY) * REVEAL_MARGIN;
    return x >= b.minX + mx && x <= b.maxX - mx && y >= b.minY + my && y <= b.maxY - my;
}

export class CommandController {
    selection = new Set<string>();
    mode: ControllerMode = { kind: 'normal' };
    /** Sticky Queue (touch HUD): append orders instead of replacing. */
    queueOrders = false;
    private lastAlert: { x: number; y: number } | null = null;
    /** Sticky Chain (touch HUD): keep placing after each blueprint. */
    chainPlace = false;

    private renderer: WarfrontRenderer;
    private hooks: ControllerHooks;
    private canvas: HTMLCanvasElement;
    private camera: CameraInput;
    private pointer: MapPointerRouter;
    private groups = new Map<number, string[]>();
    private detachKeyFns: Array<() => void> = [];
    /** True after the first successful placeStructure in the current placing session. */
    private placedThisSession = false;
    /** Cell key of the last attack-move hover search. Null forces the next search. */
    private previewCellKey: string | null = null;
    /** World point used for that search, so a selection change can refresh without a new cell. */
    private previewWorld: { x: number; y: number } | null = null;
    /** Last ids picked by the idle cycle buttons; the next press continues after them. */
    private lastIdleEngineerId: string | null = null;
    private lastIdleFactoryId: string | null = null;
    /** Units sent an order the server has not echoed yet (id -> expiry, ms). */
    private pendingOrders = new Map<string, number>();

    constructor(renderer: WarfrontRenderer, hooks: ControllerHooks) {
        this.renderer = renderer;
        this.hooks = hooks;
        this.canvas = renderer.app.canvas;
        this.canvas.style.touchAction = 'none';
        this.canvas.style.userSelect = 'none';

        this.camera = new CameraInput(renderer, hooks.getState, hooks.getLocalSlot);
        this.pointer = new MapPointerRouter(this.makeHost(), this.camera);
        this.pointer.attach();
        this.attachKeys();
        this.camera.start();
    }

    destroy(): void {
        this.camera.destroy();
        this.pointer.destroy();
        for (const detach of this.detachKeyFns) detach();
    }

    startPlacing(structureType: StructureTypeId): void {
        this.placedThisSession = false;
        this.setMode({ kind: 'placing', structureType });
        const cursor = this.pointer.getCursor();
        this.refreshPlacementPreview(cursor.x, cursor.y);
    }

    cancelMode(): void {
        this.setMode({ kind: 'normal' });
        this.renderer.setPlacementPreview(null, 0, 0, false);
    }

    setAttackMoveMode(): void {
        if (!this.hooks.canCommand()) return;
        if (this.selection.size === 0) return;
        this.setMode({ kind: 'attackMove' });
        // Armed from the HUD button: no path until the cursor is back on the map.
        if (!this.pointer.isCursorOnMap()) return;
        const cursor = this.pointer.getCursor();
        const world = this.toWorld(cursor.x, cursor.y);
        this.previewCellKey = null;
        this.refreshAttackMovePreview(world.x, world.y);
    }

    /**
     * Order from a minimap click (world coords). Attack-moves when A-mode is armed or `attackMove`;
     * otherwise moves selected units, or sets the rally point for selected structures.
     * Returns true when an order was issued (the caller should not also pan the camera).
     */
    minimapCommandAt(worldX: number, worldY: number, opts: { attackMove: boolean; queue: boolean }): boolean {
        if (!this.hooks.canCommand() || this.selection.size === 0) return false;
        const queue = opts.queue || this.queueOrders;
        if (opts.attackMove || this.mode.kind === 'attackMove') {
            const issued = this.issueAttackMoveCommand(worldX, worldY, queue);
            this.setMode({ kind: 'normal' });
            return issued;
        }
        if (this.issueGroundCommand(worldX, worldY, queue)) return true;
        return this.issueRallyAtWorld(worldX, worldY);
    }

    stopSelected(): void {
        if (!this.hooks.canCommand()) return;
        const { unitIds } = splitSelection(this.hooks.getState(), this.selection);
        const slot = this.hooks.getLocalSlot();
        if (unitIds.length > 0 && slot !== null) {
            this.submit({ type: 'stop', slotIndex: slot, unitIds });
        }
    }

    demolishSelected(): void {
        if (!this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        const targets = demolishSelection(this.hooks.getState(), this.selection, slot);
        if (!targets) return;
        this.submit({
            type: 'demolish',
            slotIndex: slot,
            unitIds: targets.unitIds,
            structureIds: targets.structureIds
        });
    }

    queueUnit(structureId: string, unitType: UnitTypeId): void {
        if (!this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        this.submit({ type: 'queueUnit', slotIndex: slot, structureId, unitType });
    }

    clearQueue(structureId: string): void {
        if (!this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        this.submit({ type: 'clearQueue', slotIndex: slot, structureId });
    }

    setAutoBuild(structureId: string, unitType: UnitTypeId): void {
        if (!this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        this.submit({ type: 'setAutoBuild', slotIndex: slot, structureId, unitType });
    }

    setHoldFire(structureIds: string[], holdFire: boolean): void {
        if (!this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        this.submit({ type: 'setHoldFire', slotIndex: slot, structureIds, holdFire });
    }

    setResearchProject(projectId: ResearchProjectId, active: boolean): void {
        if (!this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        this.submit({ type: 'setResearchProject', slotIndex: slot, projectId, active });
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
        this.camera.centerOnHome();
    }

    /** Remember where the latest structure alert happened so G can jump there. */
    setLastAlert(x: number, y: number): void {
        this.lastAlert = { x, y };
    }

    jumpToLastAlert(): void {
        if (this.lastAlert) this.camera.moveTo(this.lastAlert.x, this.lastAlert.y);
    }

    /** Whether a world point is comfortably on screen. */
    isInView(x: number, y: number): boolean {
        return isWellInView(this.renderer, x, y);
    }

    /** Select the next idle engineer (round-robin); pans only if it is off-screen. False if none free. */
    selectNextIdleEngineer(): boolean {
        const state = this.hooks.getState();
        const id = nextIdleEngineerId(
            state,
            this.hooks.getLocalSlot(),
            this.idleCursor(this.lastIdleEngineerId),
            this.pendingOrderIds()
        );
        const unit = id ? state.units[id] : undefined;
        if (!unit) return false;
        this.lastIdleEngineerId = unit.id;
        return this.selectAndReveal(unit.id, unit.x, unit.y);
    }

    /** Select every idle engineer at once. False if none free. */
    selectAllIdleEngineers(): boolean {
        const engineers = listIdleEngineers(this.hooks.getState(), this.hooks.getLocalSlot(), this.pendingOrderIds());
        if (engineers.length === 0) return false;
        this.replaceSelection(new Set(engineers.map(u => u.id)));
        const noun = engineers.length === 1 ? 'idle engineer' : 'idle engineers';
        this.hooks.onNotice?.(`Selected ${engineers.length} ${noun}.`, 'info');
        return true;
    }

    /** Ids with an order in flight; drops entries the server has echoed or that have expired. */
    pendingOrderIds(): ReadonlySet<string> {
        const state = this.hooks.getState();
        const now = Date.now();
        for (const [id, expiry] of this.pendingOrders) {
            const unit = state.units[id];
            if (!unit || unit.orders.length > 0 || now >= expiry) this.pendingOrders.delete(id);
        }
        return new Set(this.pendingOrders.keys());
    }

    private submit(action: WarfrontAction): void {
        const expiry = Date.now() + PENDING_ORDER_MS;
        if (action.type === 'command') {
            for (const id of action.unitIds) this.pendingOrders.set(id, expiry);
        } else if (action.type === 'placeStructure') {
            for (const id of action.builderIds) this.pendingOrders.set(id, expiry);
        } else if (action.type === 'stop') {
            for (const id of action.unitIds) this.pendingOrders.delete(id);
        }
        this.hooks.submit(action);
    }

    /** Select the next idle factory (round-robin); pans only if it is off-screen. False if none free. */
    selectNextIdleFactory(): boolean {
        const state = this.hooks.getState();
        const id = nextIdleFactoryId(state, this.hooks.getLocalSlot(), this.idleCursor(this.lastIdleFactoryId));
        const structure = id ? state.structures[id] : undefined;
        if (!structure) return false;
        this.lastIdleFactoryId = structure.id;
        return this.selectAndReveal(structure.id, structure.x, structure.y);
    }

    /** Continue after the single selected entity, else after the last cycled one. */
    private idleCursor(lastCycled: string | null): string | null {
        if (this.selection.size === 1) return this.selection.values().next().value as string;
        return lastCycled;
    }

    toggleOverview(): void {
        this.camera.toggleOverview();
    }

    moveCameraTo(x: number, y: number): void {
        this.camera.moveTo(x, y);
    }

    setQueueOrders(on: boolean): void {
        this.queueOrders = on;
        this.hooks.onTouchModifiersChange?.(this.queueOrders, this.chainPlace);
    }

    setChainPlace(on: boolean): void {
        this.chainPlace = on;
        this.hooks.onTouchModifiersChange?.(this.queueOrders, this.chainPlace);
    }

    toggleQueueOrders(): void {
        this.setQueueOrders(!this.queueOrders);
    }

    toggleChainPlace(): void {
        this.setChainPlace(!this.chainPlace);
    }

    private makeHost(): MapPointerHost {
        const self = this;
        return {
            get mode() {
                return self.mode;
            },
            get selection() {
                return self.selection;
            },
            get queueOrders() {
                return self.queueOrders;
            },
            get chainPlace() {
                return self.chainPlace;
            },
            renderer: this.renderer,
            getState: () => this.hooks.getState(),
            getVision: () => this.hooks.getVision(),
            getLocalSlot: () => this.hooks.getLocalSlot(),
            setMode: mode => this.setMode(mode),
            cancelMode: () => this.cancelMode(),
            clearSelection: () => this.clearSelection(),
            replaceSelection: ids => this.replaceSelection(ids),
            contextCommandAt: (x, y, q) => this.contextCommandAt(x, y, q),
            issueGroundCommand: (x, y, q) => this.issueGroundCommand(x, y, q),
            issueAttackMoveCommand: (x, y, q) => this.issueAttackMoveCommand(x, y, q),
            issueRallyAt: (x, y) => this.issueRallyAt(x, y),
            confirmPlacement: keep => this.confirmPlacement(keep),
            refreshPlacementPreview: (x, y) => this.refreshPlacementPreview(x, y),
            refreshAttackMovePreview: (x, y) => this.refreshAttackMovePreview(x, y),
            clearAttackMovePreview: () => this.clearOrderPathPreview()
        };
    }

    private setMode(mode: ControllerMode): void {
        const endPreview = this.mode.kind === 'attackMove' && mode.kind !== 'attackMove';
        if (mode.kind !== 'placing') this.placedThisSession = false;
        this.mode = mode;
        if (endPreview) this.clearOrderPathPreview();
        this.hooks.onModeChange?.(mode);
    }

    private clearOrderPathPreview(): void {
        this.previewCellKey = null;
        this.previewWorld = null;
        this.renderer.setOrderPathPreview(null);
    }

    /** Recompute the attack-move hover path only when the cursor enters a new cell. */
    private refreshAttackMovePreview(worldX: number, worldY: number): void {
        if (this.mode.kind !== 'attackMove') return;
        const key = `${worldToCol(worldX)}:${worldToRow(worldY)}`;
        if (key === this.previewCellKey) return;
        this.previewCellKey = key;
        this.previewWorld = { x: worldX, y: worldY };
        this.renderer.setOrderPathPreview(
            previewOrderPath(this.hooks.getState(), this.selection, worldX, worldY, this.hooks.getLocalSlot())
        );
    }

    /** Select one entity; move the camera only when it is outside the comfortable view area. */
    private selectAndReveal(id: string, x: number, y: number): boolean {
        this.selection = new Set([id]);
        this.emitSelection();
        if (!isWellInView(this.renderer, x, y)) this.camera.moveTo(x, y);
        return true;
    }

    private emitSelection(): void {
        this.renderer.setSelection(this.selection);
        this.hooks.onSelectionChange(new Set(this.selection));
        if (this.mode.kind !== 'attackMove' || !this.previewWorld) return;
        this.previewCellKey = null;
        this.refreshAttackMovePreview(this.previewWorld.x, this.previewWorld.y);
    }

    private replaceSelection(ids: Set<string>): void {
        this.placedThisSession = false;
        this.selection = ids;
        this.emitSelection();
    }

    private clearSelection(): void {
        this.selection.clear();
        this.emitSelection();
        this.setMode({ kind: 'normal' });
        this.pointer.resetEmptyTiming();
    }

    private toWorld(clientX: number, clientY: number): { x: number; y: number } {
        return clientToWorld(this.canvas, this.renderer, clientX, clientY);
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
        this.submit(result.action);
        this.setMode({ kind: 'normal' });
    }

    private issueRallyAt(clientX: number, clientY: number): void {
        const world = this.toWorld(clientX, clientY);
        this.issueRallyAtWorld(world.x, world.y);
    }

    private issueRallyAtWorld(x: number, y: number): boolean {
        if (!this.hooks.canCommand()) return false;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return false;
        const actions = buildRallyActions(this.hooks.getState(), this.selection, slot, x, y);
        for (const action of actions) this.submit(action);
        return actions.length > 0;
    }

    private issueGroundCommand(x: number, y: number, queue: boolean): boolean {
        if (!this.hooks.canCommand()) return false;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return false;
        const action = buildGroundCommand(this.hooks.getState(), this.selection, slot, x, y, queue);
        if (action) this.submit(action);
        return !!action;
    }

    private issueAttackMoveCommand(x: number, y: number, queue: boolean): boolean {
        if (!this.hooks.canCommand()) return false;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return false;
        const action = buildAttackMoveCommand(this.hooks.getState(), this.selection, slot, x, y, queue);
        if (action) this.submit(action);
        return !!action;
    }

    private refreshPlacementPreview(cursorX: number, cursorY: number): void {
        if (this.mode.kind !== 'placing') return;
        const world = this.toWorld(cursorX, cursorY);
        const slot = this.hooks.getLocalSlot();
        if (slot === null) {
            this.renderer.setPlacementPreview(this.mode.structureType, world.x, world.y, false);
            return;
        }
        const preview = isPlacementPreviewOk(this.hooks.getState(), slot, this.mode.structureType, world.x, world.y);
        this.renderer.setPlacementPreview(this.mode.structureType, preview.x, preview.y, preview.ok);
    }

    private confirmPlacement(keepPlacing: boolean): void {
        if (this.mode.kind !== 'placing' || !this.hooks.canCommand()) return;
        const slot = this.hooks.getLocalSlot();
        if (slot === null) return;
        const cursor = this.pointer.getCursor();
        const world = this.toWorld(cursor.x, cursor.y);
        const queue = keepPlacing || this.placedThisSession;
        const state = this.hooks.getState();
        const result = resolvePlaceStructure(
            state,
            this.selection,
            slot,
            this.mode.structureType,
            world.x,
            world.y,
            queue
        );
        if (!result.ok) {
            this.hooks.onNotice?.(result.reason, 'error');
            return;
        }
        if (!queue) {
            const replaced = countReplacedBuildOrders(state, result.builderIds);
            if (replaced > 0) {
                const plural = replaced === 1 ? '' : 's';
                this.hooks.onNotice?.(
                    `Replaced ${replaced} queued build${plural}. Hold Shift (or turn on Queue) to add to the queue instead.`,
                    'info'
                );
            }
        }
        this.submit(result.action);
        this.placedThisSession = true;
        if (!keepPlacing) this.cancelMode();
    }

    private createKeyActions(): MapKeyboardActions {
        return {
            selectAllMobile: () => this.selectAllMobileUnits(),
            setAttackMove: () => this.setAttackMoveMode(),
            stopSelected: () => this.stopSelected(),
            onEscape: () => {
                if (this.mode.kind === 'placing') this.cancelMode();
                else this.clearSelection();
            },
            centerOnHome: () => this.centerOnHome(),
            jumpToLastAlert: () => this.jumpToLastAlert(),
            selectNextIdleEngineer: () => {
                this.selectNextIdleEngineer();
            },
            selectAllIdleEngineers: () => {
                this.selectAllIdleEngineers();
            },
            toggleOverview: () => this.toggleOverview(),
            toggleTechTree: () => this.hooks.onToggleTechTree?.(),
            toggleControlsHelp: () => this.hooks.onToggleControlsHelp?.(),
            zoomIn: () => this.camera.zoomCenter(1.2),
            zoomOut: () => this.camera.zoomCenter(1 / 1.2),
            notePanKey: key => this.camera.keys.add(key),
            saveGroup: group => {
                const { unitIds } = splitSelection(this.hooks.getState(), this.selection);
                saveGroup(this.groups, group, unitIds);
            },
            recallGroup: group => {
                this.replaceSelection(recallGroup(this.groups, group, this.hooks.getState()));
            }
        };
    }

    private attachKeys(): void {
        const actions = this.createKeyActions();
        const on = (type: string, fn: EventListener) => {
            window.addEventListener(type, fn);
            this.detachKeyFns.push(() => window.removeEventListener(type, fn));
        };
        on('keydown', e => handleMapKeyDown(e as KeyboardEvent, actions));
        on('keyup', e => this.camera.keys.delete((e as KeyboardEvent).key.toLowerCase()));
        on('blur', () => this.camera.keys.clear());
    }

    private selectAllMobileUnits(): void {
        const ids = pickAllMobileUnits(this.hooks.getState(), this.hooks.getLocalSlot());
        this.replaceSelection(new Set(ids));
        this.hooks.onNotice?.(selectAllCombatNotice(ids.length), 'info');
    }
}
