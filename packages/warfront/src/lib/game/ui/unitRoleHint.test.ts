import { describe, expect, it } from 'vitest';
import { UNIT_TYPES, type UnitTypeId } from '#lib/game/constants/unitTypes.js';
import { produceButtonTitle, unitRoleHint } from '#lib/game/ui/unitRoleHint.js';

describe('unitRoleHint', () => {
    it('gives every unit a role sentence', () => {
        for (const type of Object.keys(UNIT_TYPES) as UnitTypeId[]) {
            expect(unitRoleHint(type).trim().length).toBeGreaterThan(0);
            expect(produceButtonTitle(type)).toContain(unitRoleHint(type));
        }
    });

    it('says the engineer builds and the tank fights', () => {
        expect(produceButtonTitle('engineer')).toMatch(/builds/i);
        expect(produceButtonTitle('tank')).toMatch(/fights/i);
    });

    it('keeps cost and queue instructions on the produce tooltip', () => {
        const title = produceButtonTitle('engineer');
        expect(title).toContain('30 mass, 80 energy');
        expect(title).toContain('Tap to queue, long-press or right-click to toggle auto-build.');
    });
});
