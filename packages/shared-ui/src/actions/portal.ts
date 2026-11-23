/**
 * Moves a node to `document.body` so `position: fixed` overlays escape ancestors that
 * create a containing block (transform/filter) or clip (overflow), e.g. a slide-in side panel.
 */
export function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return {
        destroy() {
            node.remove();
        }
    };
}
