import { describe, expect, it } from 'vitest';
import {
    AC_TOOLTIP,
    CURRENCY_TOOLTIP,
    GP_TOOLTIP,
    HP_TOOLTIP,
    LEVEL_TOOLTIP,
    SP_TOOLTIP,
    xpStatTooltip
} from './sheetStatTooltips';

describe('sheet stat tooltips', () => {
    it('exposes static tooltip copy', () => {
        expect(LEVEL_TOOLTIP).toContain('Character level');
        expect(HP_TOOLTIP).toContain('Hit Points');
        expect(AC_TOOLTIP).toContain('Armor Class');
        expect(GP_TOOLTIP).toContain('Gold pieces');
        expect(SP_TOOLTIP).toContain('Silver pieces');
        expect(CURRENCY_TOOLTIP).toContain(GP_TOOLTIP);
    });

    it('delegates XP tooltip to xpProgress', () => {
        const text = xpStatTooltip(0, 1);
        expect(text).toContain('Experience points');
        expect(text).toContain('level 2');
    });
});
