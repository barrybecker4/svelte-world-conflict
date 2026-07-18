import type { CharacterSheet, GameRecord } from '@dnd/game-core/types';
import { formatSpellSlotForPrompt } from '@dnd/game-core/spell/spellSlots';

function formatOneSheet(sheetId: string, sheet: CharacterSheet, tag?: string): string {
    const inv = sheet.inventory
        .map(i => `${i.id}:${i.name}${(i.quantity ?? 1) > 1 ? `×${i.quantity}` : ''}`)
        .join(', ');
    const spells = sheet.spells.map(s => `${s.id}:${s.name}(L${s.level})`).join(', ');
    const slots = Object.entries(sheet.spellSlots?.byLevel ?? {})
        .map(([lvl, s]) => formatSpellSlotForPrompt(lvl, s))
        .join(', ');
    const prefix = tag ? `${tag} ` : '';
    return (
        `- ${prefix}sheetId "${sheetId}" (${sheet.name}, ${sheet.race} ${sheet.class}): ` +
        `HP ${sheet.hp.current}/${sheet.hp.max}; XP ${sheet.xp ?? 0} (L${sheet.level}); ` +
        `currency ${sheet.gold} gp, ${sheet.silver ?? 0} sp; inventory: ${inv || '(none)'}; ` +
        `spells: ${spells || '(none)'}; slots: ${slots || '(none)'}; ` +
        `languages: ${(sheet.languages ?? ['Common']).join(', ')}; ` +
        `features: ${(sheet.features ?? []).join(', ') || '(none)'}`
    );
}

/** PC sheets plus active companion sheets (GM-only; never shown to players). */
export function formatSheetSnapshot(game: GameRecord): string {
    const lines: string[] = [];
    for (const [slotKey, sheet] of Object.entries(game.dnd.sheets)) {
        lines.push(formatOneSheet(slotKey, sheet));
    }
    for (const [id, sheet] of Object.entries(game.dnd.companionSheets ?? {})) {
        const status = game.dnd.companions?.byId[id]?.status;
        if (status && status !== 'active') continue;
        lines.push(formatOneSheet(id, sheet, '[companion]'));
    }
    return lines.join('\n');
}

/** Active companions/forces for bookkeeping and narrative GM context. */
export function formatTravelersForPrompt(game: GameRecord, followGroupId?: string): string {
    const lines: string[] = [];
    for (const c of Object.values(game.dnd.companions?.byId ?? {})) {
        if (c.status !== 'active') continue;
        if (followGroupId && c.followGroupId !== followGroupId) continue;
        const facts = c.knownFacts.length ? ` knownFacts=[${c.knownFacts.join(', ')}]` : '';
        lines.push(`- companion id "${c.id}" name "${c.name}" followGroup=${c.followGroupId}${facts}`);
    }
    for (const f of Object.values(game.dnd.forces?.byId ?? {})) {
        if (f.status !== 'active') continue;
        if (followGroupId && f.followGroupId !== followGroupId) continue;
        const facts = f.knownFacts.length ? ` knownFacts=[${f.knownFacts.join(', ')}]` : '';
        lines.push(
            `- force id "${f.id}" label "${f.label}" count=${f.count}` +
                `${f.quality ? ` quality=${f.quality}` : ''}` +
                `${f.morale ? ` morale=${f.morale}` : ''} followGroup=${f.followGroupId}${facts}`
        );
    }
    return lines.join('\n') || '(none)';
}
