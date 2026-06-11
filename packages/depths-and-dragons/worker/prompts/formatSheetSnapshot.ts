import type { GameRecord } from '@dnd/game-core/types';
import { formatSpellSlotForPrompt } from '@dnd/game-core/spell/spellSlots';

export function formatSheetSnapshot(game: GameRecord): string {
    const lines: string[] = [];
    for (const [slotKey, sheet] of Object.entries(game.dnd.sheets)) {
        const inv = sheet.inventory
            .map((i) => `${i.id}:${i.name}${(i.quantity ?? 1) > 1 ? `×${i.quantity}` : ''}`)
            .join(', ');
        const spells = sheet.spells.map((s) => `${s.id}:${s.name}(L${s.level})`).join(', ');
        const slots = Object.entries(sheet.spellSlots?.byLevel ?? {})
            .map(([lvl, s]) => formatSpellSlotForPrompt(lvl, s))
            .join(', ');
        lines.push(
            `- sheetId "${slotKey}" (${sheet.name}, ${sheet.race} ${sheet.class}): ` +
                `HP ${sheet.hp.current}/${sheet.hp.max}; XP ${sheet.xp ?? 0} (L${sheet.level}); ` +
                `currency ${sheet.gold} gp, ${sheet.silver ?? 0} sp; inventory: ${inv || '(none)'}; ` +
                `spells: ${spells || '(none)'}; slots: ${slots || '(none)'}; ` +
                `languages: ${(sheet.languages ?? ['Common']).join(', ')}; ` +
                `features: ${(sheet.features ?? []).join(', ') || '(none)'}`
        );
    }
    return lines.join('\n');
}
