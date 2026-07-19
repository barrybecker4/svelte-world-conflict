/** Canvas / HUD hit tests for map secondary-click handling. */

export function isOverCanvas(canvas: HTMLCanvasElement, clientX: number, clientY: number): boolean {
    const rect = canvas.getBoundingClientRect();
    return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
}

export function isHudTarget(canvas: HTMLCanvasElement, target: EventTarget | null): boolean {
    if (typeof Element === 'undefined' || !(target instanceof Element)) return false;
    if (target === canvas || canvas.contains(target)) return false;
    return Boolean(target.closest('button, a, input, textarea, select, [role="button"], label'));
}

export function isMapSecondary(
    canvas: HTMLCanvasElement,
    e: Event,
    clientX: number,
    clientY: number
): boolean {
    if (isHudTarget(canvas, e.target)) return false;
    if (isOverCanvas(canvas, clientX, clientY)) return true;
    const t = e.target;
    return t === canvas || (typeof Node !== 'undefined' && t instanceof Node && canvas.contains(t));
}
