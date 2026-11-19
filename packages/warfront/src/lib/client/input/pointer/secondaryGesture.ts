import { isOverCanvas } from '#lib/client/input/pointer/mapHitTest.js';

/**
 * Trackpad/Mac secondary-click quirks: button-0 + contextmenu, off-canvas coords,
 * and multiple of mouseup/auxclick/contextmenu/pointerup for one physical gesture.
 * `tryConsume` allows only one command per gesture (replaces a wall-clock debounce).
 */
export class SecondaryGesture {
    secondaryArmed = false;
    suppressNextClick = false;
    lastCanvasPoint = { x: 0, y: 0 };

    /** True until the first secondary command of this gesture is issued. */
    private open = true;

    /** New pointer gesture: allow one secondary command again. */
    onPointerDown(secondaryButton: boolean): void {
        this.suppressNextClick = false;
        this.open = true;
        this.secondaryArmed = secondaryButton;
    }

    /** Mouse button-2 down (may arrive without a prior pointerdown in tests / quirks). */
    armSecondary(): void {
        this.secondaryArmed = true;
        this.open = true;
    }

    noteCanvasPoint(clientX: number, clientY: number): void {
        this.lastCanvasPoint = { x: clientX, y: clientY };
    }

    /** Prefer live coords when over the canvas; else last known map point. */
    resolveClientPoint(
        canvas: HTMLCanvasElement,
        clientX: number,
        clientY: number
    ): { x: number; y: number } {
        if (isOverCanvas(canvas, clientX, clientY)) return { x: clientX, y: clientY };
        return { ...this.lastCanvasPoint };
    }

    /**
     * Claim the single secondary command slot for this gesture.
     * Returns false when a duplicate listener already issued the order.
     */
    tryConsume(): boolean {
        if (!this.open) return false;
        this.open = false;
        this.suppressNextClick = true;
        this.secondaryArmed = false;
        return true;
    }

    shouldIgnoreClick(): boolean {
        return this.suppressNextClick || this.secondaryArmed;
    }

    clearClickSuppress(): void {
        this.suppressNextClick = false;
        this.secondaryArmed = false;
    }
}
