import { MAX_ROLLS_PER_TURN } from '../../dice/dice';
import type { PlannedRoll } from '../../dice/resolveRolls';
import type { ChatMessage, GameRecord } from '../../types';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import { combatHostilesForAnchorSlot } from './combatHostiles';
import { targetAcForHostiles } from './ensurePcCombatRollsInBeatPlan';

const SPELL_INTENT_RE =
    /\b(cast(?:ing)?|fire bolt|firebolt|eldritch blast|magic missile|sacred flame|ray of frost|shocking grasp|chill touch|vicious mockery|guiding bolt|burning hands|thunderwave|faerie fire|scorching ray)\b/i;

const SPELL_DAMAGE_BY_KEY: Record<string, string> = {
    'fire bolt': '1d10',
    firebolt: '1d10',
    'eldritch blast': '1d10',
    'magic missile': '1d4+1',
    'sacred flame': '1d8',
    'ray of frost': '1d8',
    'shocking grasp': '1d8',
    'chill touch': '1d8',
    'vicious mockery': '1d4',
    'guiding bolt': '4d6',
    'burning hands': '3d6',
    thunderwave: '2d8',
    'faerie fire': '0',
    'scorching ray': '2d6'
};

export function slotsWithSpellIntent(
    userBatch: ChatMessage[],
    presentSlots: number[]
): Array<{ slot: number; spellLabel: string; damageExpression: string }> {
    const allowed = new Set(presentSlots);
    const out: Array<{ slot: number; spellLabel: string; damageExpression: string }> = [];
    const seen = new Set<number>();

    for (const msg of userBatch) {
        if (msg.authorSlot === 'DM' || typeof msg.authorSlot !== 'number') continue;
        if (!allowed.has(msg.authorSlot)) continue;
        if (msg.kind === 'ooc' || !SPELL_INTENT_RE.test(msg.text)) continue;
        if (seen.has(msg.authorSlot)) continue;
        seen.add(msg.authorSlot);

        const lower = msg.text.toLowerCase();
        let spellLabel = 'Spell';
        let damageExpression = '1d8';
        for (const [key, expr] of Object.entries(SPELL_DAMAGE_BY_KEY)) {
            if (lower.includes(key)) {
                spellLabel = key.replace(/\b\w/g, (c) => c.toUpperCase());
                damageExpression = expr;
                break;
            }
        }
        if (spellLabel === 'Spell' && /\bcast\b/i.test(msg.text)) {
            const castMatch = msg.text.match(/\bcast\s+([a-z][\w\s'-]{1,40})/i);
            if (castMatch?.[1]) {
                spellLabel = castMatch[1].trim().replace(/\s+/g, ' ');
                damageExpression = '1d8';
            }
        }
        out.push({ slot: msg.authorSlot, spellLabel, damageExpression });
    }
    return out;
}

function spellRollExists(rolls: PlannedRoll[], slot: number, spellLabel: string): boolean {
    const sheetId = String(slot);
    const needle = spellLabel.toLowerCase();
    return rolls.some(
        (r) =>
            r.sheetId === sheetId &&
            r.kind === 'attack' &&
            r.label.toLowerCase().includes(needle)
    );
}

export interface EnsurePcSpellRollsResult {
    plan: PlayerBeatPlan;
    injectedSpellAttacks: number;
}

export function ensurePcSpellRollsInBeatPlan(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number,
    presentSlots: number[],
    userBatch: ChatMessage[] = []
): EnsurePcSpellRollsResult {
    const empty = { plan: beatPlan, injectedSpellAttacks: 0 };
    if (anchorSlot == null) return empty;
    if (combatHostilesForAnchorSlot(game, anchorSlot).length === 0) return empty;

    const casters = slotsWithSpellIntent(userBatch, presentSlots);
    if (casters.length === 0) return empty;

    const vsAc = targetAcForHostiles(game, anchorSlot);
    const rolls: PlannedRoll[] = [...beatPlan.rolls];
    let injected = 0;

    for (const { slot, spellLabel, damageExpression } of casters) {
        if (rolls.length + 2 > MAX_ROLLS_PER_TURN) break;
        const sheet = game.dnd.sheets[String(slot)];
        if (!sheet) continue;
        if (spellRollExists(rolls, slot, spellLabel)) continue;

        const attackId = `srv-pc-${slot}-spell-atk`;
        if (rolls.some((r) => r.id === attackId)) continue;

        rolls.push({
            id: attackId,
            label: `${sheet.name} ${spellLabel}`,
            kind: 'attack',
            sheetId: String(slot),
            vsAc
        });
        if (damageExpression !== '0') {
            rolls.push({
                id: `${attackId}-dmg`,
                label: `${spellLabel} damage`,
                kind: 'damage',
                expression: damageExpression,
                onlyIfRollId: attackId
            });
        }
        injected += 1;
    }

    if (injected === 0) return empty;
    return { plan: { ...beatPlan, rolls }, injectedSpellAttacks: injected };
}
