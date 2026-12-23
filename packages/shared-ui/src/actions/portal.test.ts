import { afterEach, describe, expect, it } from 'vitest';
import { portal } from './portal';

describe('portal', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('appends to document.body when no overlay host exists', () => {
        const node = document.createElement('div');
        node.className = 'modal-backdrop';
        const action = portal(node);

        expect(node.parentElement).toBe(document.body);

        action.destroy();
        expect(node.parentElement).toBeNull();
    });

    it('appends to [data-overlay-portal] when present so overlays share that stacking context', () => {
        const shell = document.createElement('div');
        shell.className = 'game-root';
        shell.style.zIndex = '2147483646';

        const overlayHost = document.createElement('div');
        overlayHost.setAttribute('data-overlay-portal', '');
        shell.appendChild(overlayHost);

        const map = document.createElement('div');
        map.className = 'map-svg';
        shell.appendChild(map);

        document.body.appendChild(shell);

        const node = document.createElement('div');
        node.className = 'modal-backdrop';
        const action = portal(node);

        expect(node.parentElement).toBe(overlayHost);
        expect(shell.contains(node)).toBe(true);
        expect(document.body.contains(node)).toBe(true);

        action.destroy();
        expect(overlayHost.contains(node)).toBe(false);
    });
});
