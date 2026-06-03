import { xpProgressTooltip } from '../progression/xpProgress';

export const LEVEL_TOOLTIP =
    'Character level. Sets hit dice, spell slots, and features gained as you earn XP.';

export const HP_TOOLTIP =
    'Hit Points (HP). Your current health versus your maximum. At 0 HP you fall unconscious and begin making death saves.';

export const AC_TOOLTIP =
    'Armor Class (AC). How hard you are to hit in combat; attackers must meet or beat this number on their attack roll.';

export const GP_TOOLTIP = 'Gold pieces (gp). Standard coin used for purchases, lodging, and gear.';

export const SP_TOOLTIP = 'Silver pieces (sp). Smaller coin; 10 sp equals 1 gp.';

export const CURRENCY_TOOLTIP = `${GP_TOOLTIP} ${SP_TOOLTIP}`;

export function xpStatTooltip(xp: number, level: number): string {
    return xpProgressTooltip(xp, level);
}
