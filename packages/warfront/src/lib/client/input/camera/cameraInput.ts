import { fitZoom, zoomAt } from '#lib/client/camera/camera.js';
import { panDeltaFromKeys } from '#lib/client/input/camera/cameraPan.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { WarfrontRenderer } from '#lib/renderer/WarfrontRenderer.js';

/** Camera pan/zoom/overview + middle/right drag + key-pan rAF loop. */
export class CameraInput {
    readonly keys = new Set<string>();

    private renderer: WarfrontRenderer;
    private getState: () => WarfrontState;
    private getLocalSlot: () => number | null;
    private savedZoom: number | null = null;
    private panDrag: { x: number; y: number } | null = null;
    private rafId: number | null = null;
    private lastFrame = 0;

    constructor(
        renderer: WarfrontRenderer,
        getState: () => WarfrontState,
        getLocalSlot: () => number | null
    ) {
        this.renderer = renderer;
        this.getState = getState;
        this.getLocalSlot = getLocalSlot;
    }

    start(): void {
        this.lastFrame = performance.now();
        const loop = (now: number) => {
            this.updateKeyPan((now - this.lastFrame) / 1000);
            this.lastFrame = now;
            this.rafId = requestAnimationFrame(loop);
        };
        this.rafId = requestAnimationFrame(loop);
    }

    destroy(): void {
        if (this.rafId !== null) cancelAnimationFrame(this.rafId);
        this.rafId = null;
        this.keys.clear();
        this.panDrag = null;
    }

    moveTo(x: number, y: number): void {
        this.renderer.camera.x = x;
        this.renderer.camera.y = y;
    }

    centerOnHome(): void {
        const state = this.getState();
        const slot = this.getLocalSlot();
        for (const id of Object.keys(state.structures)) {
            const s = state.structures[id]!;
            if (s.type === 'hq' && s.owner === slot) {
                this.moveTo(s.x, s.y);
                return;
            }
        }
    }

    toggleOverview(): void {
        const state = this.getState();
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

    zoomCenter(factor: number): void {
        zoomAt(
            this.renderer.camera,
            factor,
            this.renderer.viewWidth / 2,
            this.renderer.viewHeight / 2,
            this.renderer.viewWidth,
            this.renderer.viewHeight
        );
    }

    onWheel(e: WheelEvent, canvas: HTMLCanvasElement): void {
        e.preventDefault();
        const isZoomGesture =
            e.ctrlKey ||
            e.metaKey ||
            e.deltaMode === WheelEvent.DOM_DELTA_LINE ||
            e.deltaMode === WheelEvent.DOM_DELTA_PAGE;

        if (isZoomGesture) {
            const rect = canvas.getBoundingClientRect();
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

    beginPanDrag(clientX: number, clientY: number): void {
        this.panDrag = { x: clientX, y: clientY };
    }

    /** @returns true when a middle- or right-mouse pan drag is active. */
    updatePanDrag(clientX: number, clientY: number): boolean {
        if (!this.panDrag) return false;
        const camera = this.renderer.camera;
        camera.x -= (clientX - this.panDrag.x) / camera.zoom;
        camera.y -= (clientY - this.panDrag.y) / camera.zoom;
        this.panDrag = { x: clientX, y: clientY };
        return true;
    }

    endPanDrag(): void {
        this.panDrag = null;
    }

    /** Pan by screen-pixel delta (two-finger drag). */
    panByScreenDelta(dx: number, dy: number): void {
        const camera = this.renderer.camera;
        camera.x -= dx / camera.zoom;
        camera.y -= dy / camera.zoom;
    }

    /** Pinch zoom keeping the world point under a screen position stationary. */
    pinchZoomAt(factor: number, clientX: number, clientY: number, canvas: HTMLCanvasElement): void {
        if (Math.abs(factor - 1) < 0.001) return;
        const rect = canvas.getBoundingClientRect();
        zoomAt(
            this.renderer.camera,
            factor,
            clientX - rect.left,
            clientY - rect.top,
            this.renderer.viewWidth,
            this.renderer.viewHeight
        );
    }

    private updateKeyPan(dtSec: number): void {
        const camera = this.renderer.camera;
        const { dx, dy } = panDeltaFromKeys(this.keys, dtSec, camera.zoom);
        if (dx !== 0 || dy !== 0) {
            camera.x += dx;
            camera.y += dy;
        }
    }
}
