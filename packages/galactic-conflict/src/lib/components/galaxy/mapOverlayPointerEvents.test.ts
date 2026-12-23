import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = dirname(fileURLToPath(import.meta.url));

function read(relativePath: string): string {
    return readFileSync(join(dir, relativePath), 'utf8');
}

describe('map overlay pointer-events contracts (#527)', () => {
    it('Armada root group opts out of pointer events', () => {
        const source = read('Armada.svelte');
        expect(source).toMatch(/pointer-events="none"/);
        expect(source).toMatch(/\.armada\s*\{[^}]*pointer-events:\s*none/);
    });

    it('DragVisualization preview opts out of pointer events', () => {
        const source = read('DragVisualization.svelte');
        expect(source).toMatch(/data-testid="drag-preview"/);
        expect(source).toMatch(/pointer-events="none"/);
        expect(source).toMatch(/\.drag-preview\s*\{[^}]*pointer-events:\s*none/);
    });

    it('battle connector and planet ring opt out while the panel stays interactive', () => {
        const source = read('battle-animation/BattleAnimationOverlay.svelte');
        expect(source).toMatch(/class="battle-connector"/);
        expect(source).toMatch(/class="battle-planet-ring"/);
        expect(source).toMatch(/\.battle-connector,\s*\n\s*\.battle-planet-ring\s*\{[^}]*pointer-events:\s*none/);
        expect(source).toMatch(/\.battle-overlay\s*\{[^}]*pointer-events:\s*all/);
    });

    it('GalaxyMap draws armadas after planets so arrivals are visible without blocking drops', () => {
        const source = read('GalaxyMap.svelte');
        const planetsIdx = source.indexOf('<!-- Planets (interactive hit targets) -->');
        const armadasIdx = source.indexOf(
            '<!-- Armadas above planets so arrivals are visible; pointer-events:none so they never block drops -->'
        );
        expect(planetsIdx).toBeGreaterThan(-1);
        expect(armadasIdx).toBeGreaterThan(planetsIdx);
    });
});
