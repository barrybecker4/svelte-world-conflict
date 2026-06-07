import { MAX_ROLLS_PER_TURN } from '../../dice/dice';
import { abilityModifier, primaryAttackAbility } from '../../dice/dnd5eModifiers';
import type { PlannedRoll } from '../../dice/resolveRolls';
import {
    normalizeMonsterEntityId,
    resolveMonsterEntry,
    type MonsterSpawnTier
} from '../../monsters/monsterCompendium';
import type { CharacterSheet, ChatMessage, GameRecord } from '../../types';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import { combatHostilesForAnchorSlot } from './combatHostiles';
import { pcAttackRollCount } from './combatBeatPlanUtils';

const ATTACK_INTENT_RE =
    /\b(attack|strike|hit|slash|stab|shoot|fire at|swing|cleave|smash|punch|kick|chop|hack|swipe)\b/i;

const CLASS_WEAPON_LABEL: Record<string, string> = {
    barbarian: 'Greataxe',
    bard: 'Rapier',
    cleric: 'Mace',
    druid: 'Scimitar',
    fighter: 'Longsword',
    monk: 'Unarmed strike',
    paladin: 'Longsword',
    ranger: 'Longsword',
    rogue: 'Rapier',
    sorcerer: 'Dagger',
    warlock: 'Dagger',
    wizard: 'Dagger'
};

const CLASS_DAMAGE_DIE: Record<string, string> = {
    barbarian: '1d12',
    monk: '1d4',
    rogue: '1d6',
    bard: '1d8',
    ranger: '1d8',
    fighter: '1d8',
    paladin: '1d8',
    cleric: '1d6',
    druid: '1d6',
    sorcerer: '1d4',
    warlock: '1d4',
    wizard: '1d4'
};

const MONSTER_AC: Record<string, number> = {
    zombie: 8,
    skeleton: 13,
    ghoul: 12,
    wolf: 13,
    goblin: 15,
    kobold: 12
};

function defaultMonsterAc(entityId: string, tier?: MonsterSpawnTier): number {
    const key = normalizeMonsterEntityId(entityId);
    const fixed = MONSTER_AC[key];
    if (fixed != null) return fixed;
    if (tier === 'weak') return 12;
    if (tier === 'tough') return 16;
    return 13;
}

export function targetAcForHostiles(game: GameRecord, anchorSlot: number): number {
    const hostiles = combatHostilesForAnchorSlot(game, anchorSlot);
    if (hostiles.length === 0) return 13;
    const primary = hostiles[0]!;
    const entry = resolveMonsterEntry(primary.entityId, primary.label);
    return defaultMonsterAc(primary.entityId, entry?.tier);
}

function damageExpressionForSheet(sheet: CharacterSheet): string {
    const cls = sheet.class.trim().toLowerCase();
    const die = CLASS_DAMAGE_DIE[cls] ?? '1d6';
    const ab = primaryAttackAbility(sheet.class);
    const mod = abilityModifier(sheet.abilities[ab]);
    return mod >= 0 ? `${die}+${mod}` : `${die}${mod}`;
}

function attackLabelForSheet(sheet: CharacterSheet): string {
    const weaponish = sheet.inventory?.find((item) =>
        /\b(axe|sword|bow|dagger|mace|rapier|club|spear|hammer|staff|crossbow|javelin|scimitar|morningstar|pick|claw|bite|fist|unarmed)\b/i.test(
            item.name
        )
    );
    if (weaponish?.name) return weaponish.name;
    return CLASS_WEAPON_LABEL[sheet.class.trim().toLowerCase()] ?? 'Weapon';
}

function slotsWithAttackIntent(
    userBatch: ChatMessage[],
    presentSlots: number[]
): number[] {
    const allowed = new Set(presentSlots);
    const slots: number[] = [];
    const seen = new Set<number>();
    for (const msg of userBatch) {
        if (msg.authorSlot === 'DM') continue;
        if (typeof msg.authorSlot !== 'number') continue;
        if (!allowed.has(msg.authorSlot)) continue;
        const isAttack =
            msg.kind === 'action' ||
            (msg.kind !== 'ooc' && ATTACK_INTENT_RE.test(msg.text));
        if (!isAttack || seen.has(msg.authorSlot)) continue;
        seen.add(msg.authorSlot);
        slots.push(msg.authorSlot);
    }
    return slots;
}

export interface EnsurePcCombatRollsResult {
    plan: PlayerBeatPlan;
    injectedPcAttacks: number;
}

/**
 * When players attack in combat but the beat plan omitted PC rolls, inject attack+damage pairs
 * so server resolves dice and Dice Theater can show them.
 */
export function ensurePcCombatRollsInBeatPlan(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number,
    presentSlots: number[],
    userBatch: ChatMessage[] = []
): EnsurePcCombatRollsResult {
    const empty = { plan: beatPlan, injectedPcAttacks: 0 };
    if (anchorSlot == null || pcAttackRollCount(beatPlan) > 0) return empty;
    if (combatHostilesForAnchorSlot(game, anchorSlot).length === 0) return empty;

    const actingSlots = slotsWithAttackIntent(userBatch, presentSlots);
    if (actingSlots.length === 0) return empty;

    const vsAc = targetAcForHostiles(game, anchorSlot);
    const rolls: PlannedRoll[] = [...beatPlan.rolls];
    let injected = 0;

    for (const slot of actingSlots) {
        if (rolls.length + 2 > MAX_ROLLS_PER_TURN) break;
        const sheet = game.dnd.sheets[String(slot)];
        if (!sheet) continue;
        const attackId = `srv-pc-${slot}-atk`;
        if (rolls.some((r) => r.id === attackId)) continue;
        const weapon = attackLabelForSheet(sheet);
        rolls.push({
            id: attackId,
            label: `${sheet.name} ${weapon}`,
            kind: 'attack',
            sheetId: String(slot),
            vsAc
        });
        rolls.push({
            id: `${attackId}-dmg`,
            label: `${weapon} damage`,
            kind: 'damage',
            expression: damageExpressionForSheet(sheet),
            onlyIfRollId: attackId
        });
        injected += 1;
    }

    if (injected === 0) return empty;
    return { plan: { ...beatPlan, rolls }, injectedPcAttacks: injected };
}
