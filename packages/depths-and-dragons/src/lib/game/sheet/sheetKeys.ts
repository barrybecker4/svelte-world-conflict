import type { CharacterSheet } from '../types';

export function resolveSheetKey(
    sheets: Record<string, CharacterSheet>,
    sheetId: string
): string | null {
    if (sheets[sheetId]) return sheetId;
    const legacy = sheetId.match(/^sheet-(\d+)$/);
    if (legacy) {
        const slot = legacy[1]!;
        if (sheets[slot]) return slot;
    }
    for (const [key, sheet] of Object.entries(sheets)) {
        if (sheet.id === sheetId) return key;
    }
    return null;
}
