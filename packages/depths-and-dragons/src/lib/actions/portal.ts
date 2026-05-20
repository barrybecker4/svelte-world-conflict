export function portal(node: HTMLElement, target: string | HTMLElement = 'body') {
    if (typeof document === 'undefined') return;
    const targetEl =
        typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (!targetEl) return;
    targetEl.appendChild(node);
    return {
        destroy() {
            node.remove();
        }
    };
}
