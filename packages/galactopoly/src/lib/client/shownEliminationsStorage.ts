/**
 * Persist which bankruptcy eliminations the local client has already acknowledged,
 * so a reload does not re-open the blocking BANKRUPTCY dialog for the same seats.
 */
const STORAGE_PREFIX = 'galactopoly_shown_eliminations:';

function storageKey(gameId: string): string {
    return `${STORAGE_PREFIX}${gameId}`;
}

export function loadShownEliminations(gameId: string): Set<number> {
    if (typeof sessionStorage === 'undefined') return new Set();
    try {
        const raw = sessionStorage.getItem(storageKey(gameId));
        if (!raw) return new Set();
        const parsed = JSON.parse(raw) as unknown;
        if (!Array.isArray(parsed)) return new Set();
        return new Set(parsed.filter((n): n is number => typeof n === 'number'));
    } catch {
        return new Set();
    }
}

export function persistShownElimination(gameId: string, slotIndex: number): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
        const next = loadShownEliminations(gameId);
        next.add(slotIndex);
        sessionStorage.setItem(storageKey(gameId), JSON.stringify([...next]));
    } catch {
        // sessionStorage may be unavailable; dialog may reappear on reload
    }
}

export function clearShownEliminations(gameId: string): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
        sessionStorage.removeItem(storageKey(gameId));
    } catch {
        // ignore
    }
}
