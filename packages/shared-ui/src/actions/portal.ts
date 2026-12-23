/**
 * Moves a node into an overlay host so `position: fixed` overlays escape ancestors that
 * create a containing block (transform/filter) or clip (overflow), e.g. a slide-in side panel.
 *
 * Prefers `[data-overlay-portal]` when present (e.g. inside a high z-index game shell that
 * must sit above AdSense body hosts) so portaled dialogs share that stacking context and
 * still paint above the map. Falls back to `document.body`.
 */
export function portal(node: HTMLElement) {
    const target =
        (typeof document !== 'undefined' && (document.querySelector('[data-overlay-portal]') as HTMLElement | null)) ||
        document.body;
    target.appendChild(node);
    return {
        destroy() {
            node.remove();
        }
    };
}
