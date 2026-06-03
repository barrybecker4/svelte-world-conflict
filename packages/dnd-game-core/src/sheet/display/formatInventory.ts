import type { Item } from '../../types';

export function formatItemLine(item: Item): string {
    const qty = item.quantity ?? 1;
    return qty > 1 ? `${item.name} ×${qty}` : item.name;
}
