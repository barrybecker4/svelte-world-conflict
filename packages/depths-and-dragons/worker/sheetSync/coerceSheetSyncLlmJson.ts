/** Common sheet-sync LLM shape mistakes fixed before Zod (worker-only). */
export function coerceSheetSyncLlmJson(raw: unknown, witnessSheetIds: string[]): unknown {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
    const o = raw as Record<string, unknown>;
    const soleSheetId = witnessSheetIds.length === 1 ? witnessSheetIds[0] : undefined;

    if (looksLikeBareHp(o) && soleSheetId) {
        return { deltas: [{ sheetId: soleSheetId, hp: pickHpFields(o) }] };
    }

    if (o.hp && typeof o.hp === 'object' && !Array.isArray(o.hp) && soleSheetId && !Array.isArray(o.deltas)) {
        return { deltas: [{ sheetId: soleSheetId, hp: pickHpFields(o.hp as Record<string, unknown>) }] };
    }

    if (looksLikeBareInventoryItem(o) && soleSheetId && !Array.isArray(o.deltas)) {
        return { deltas: [inventoryItemToDelta(soleSheetId, o)] };
    }

    if (!Array.isArray(o.deltas)) return raw;

    const deltas = o.deltas.map((entry) => coerceSheetDeltaEntry(entry, soleSheetId));
    return { ...o, deltas };
}

function looksLikeBareHp(o: Record<string, unknown>): boolean {
    const keys = Object.keys(o);
    if (keys.length === 0 || keys.length > 2) return false;
    if (!keys.every((k) => k === 'current' || k === 'max')) return false;
    return typeof o.current === 'number' || typeof o.max === 'number';
}

function pickHpFields(o: Record<string, unknown>): { current?: number; max?: number } {
    const hp: { current?: number; max?: number } = {};
    if (typeof o.current === 'number') hp.current = o.current;
    if (typeof o.max === 'number') hp.max = o.max;
    return hp;
}

function coerceSheetDeltaEntry(entry: unknown, soleSheetId: string | undefined): unknown {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
    const d = entry as Record<string, unknown>;
    const sheetId =
        d.sheetId != null
            ? String(d.sheetId)
            : soleSheetId;
    if (!sheetId) return entry;

    if (d.hp && typeof d.hp === 'object' && !Array.isArray(d.hp)) {
        if (d.sheetId != null) return entry;
        return { ...d, sheetId, hp: d.hp };
    }

    if (looksLikeBareHp(d)) {
        return { sheetId, hp: pickHpFields(d) };
    }

    if (('current' in d || 'max' in d) && !d.hp) {
        const { current, max, ...rest } = d;
        const hp: { current?: number; max?: number } = {};
        if (typeof current === 'number') hp.current = current;
        if (typeof max === 'number') hp.max = max;
        return { ...rest, sheetId, hp };
    }

    if (looksLikeBareInventoryItem(d)) {
        return inventoryItemToDelta(sheetId, d);
    }

    if (d.sheetId == null && soleSheetId) {
        return { ...d, sheetId: soleSheetId };
    }

    return entry;
}

const INVENTORY_ITEM_KEYS = new Set(['id', 'name', 'quantity']);

function looksLikeBareInventoryItem(o: Record<string, unknown>): boolean {
    const keys = Object.keys(o);
    if (keys.length === 0 || !keys.every((k) => INVENTORY_ITEM_KEYS.has(k))) return false;
    return typeof o.id === 'string' && o.id.trim() !== '' && typeof o.name === 'string' && o.name.trim() !== '';
}

/** Bare {id,name} usually means loss (thrown/consumed); {id,name,quantity} means loot gained. */
function inventoryItemToDelta(
    sheetId: string,
    item: Record<string, unknown>
): { sheetId: string; inventoryAdd?: { id: string; name: string; quantity?: number }[]; inventoryRemove?: string[] } {
    if (typeof item.quantity === 'number') {
        return {
            sheetId,
            inventoryAdd: [
                {
                    id: String(item.id),
                    name: String(item.name),
                    quantity: item.quantity
                }
            ]
        };
    }
    return { sheetId, inventoryRemove: [String(item.id)] };
}
