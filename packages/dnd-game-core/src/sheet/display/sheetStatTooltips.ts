import type { AbilityKey } from '../../ability/abilityGeneration';
import { xpProgressTooltip } from '../progression/xpProgress';

export const LEVEL_TOOLTIP = 'Character level. Sets hit dice, spell slots, and features gained as you earn XP.';

export const HP_TOOLTIP =
    'Hit Points (HP). Your current health versus your maximum. At 0 HP you fall unconscious and begin making death saves.';

export const AC_TOOLTIP =
    'Armor Class (AC). How hard you are to hit in combat; attackers must meet or beat this number on their attack roll.';

export const GP_TOOLTIP = 'Gold pieces (gp). Standard coin used for purchases, lodging, and gear.';

export const SP_TOOLTIP = 'Silver pieces (sp). Smaller coin; 10 sp equals 1 gp.';

export const CURRENCY_TOOLTIP = `${GP_TOOLTIP} ${SP_TOOLTIP}`;

const ABILITY_USES: Record<AbilityKey, string> = {
    STR: 'Melee attack and damage rolls, Athletics checks, and how much you can carry.',
    DEX: 'Ranged attacks, Armor Class and initiative when applicable, Stealth, and Acrobatics.',
    CON: 'Hit points and Constitution saving throws, including concentration on spells.',
    INT: 'Knowledge skills, Investigation, and Wizard spellcasting.',
    WIS: 'Perception, Insight, and Cleric, Druid, and Ranger spellcasting.',
    CHA: 'Social skills and Bard, Paladin, Sorcerer, and Warlock spellcasting.'
};

export const ABILITY_TOOLTIPS: Record<AbilityKey, string> = {
    STR: `Strength (STR). ${ABILITY_USES.STR}`,
    DEX: `Dexterity (DEX). ${ABILITY_USES.DEX}`,
    CON: `Constitution (CON). ${ABILITY_USES.CON}`,
    INT: `Intelligence (INT). ${ABILITY_USES.INT}`,
    WIS: `Wisdom (WIS). ${ABILITY_USES.WIS}`,
    CHA: `Charisma (CHA). ${ABILITY_USES.CHA}`
};

export function abilityStatTooltip(key: AbilityKey): string {
    return ABILITY_TOOLTIPS[key];
}

export function xpStatTooltip(xp: number, level: number): string {
    return xpProgressTooltip(xp, level);
}
