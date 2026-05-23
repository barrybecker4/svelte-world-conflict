export const ASIDE_WIDTH_STORAGE_KEY = 'dnd-play-aside-width';
export const DEFAULT_ASIDE_WIDTH_PX = 320;
export const MIN_CHAT_WIDTH_PX = 280;
export const MIN_ASIDE_WIDTH_PX = 240;
export const MAX_ASIDE_WIDTH_PX = 720;
export const ASIDE_MAX_FRACTION = 0.55;

export function clampAsideWidth(containerWidth: number, desired: number): number {
    const maxByFraction = Math.floor(containerWidth * ASIDE_MAX_FRACTION);
    const maxAside = Math.min(MAX_ASIDE_WIDTH_PX, maxByFraction);
    const maxAllowed = Math.max(
        MIN_ASIDE_WIDTH_PX,
        containerWidth - MIN_CHAT_WIDTH_PX
    );
    const upper = Math.min(maxAside, maxAllowed);
    return Math.min(Math.max(desired, MIN_ASIDE_WIDTH_PX), upper);
}

export function loadStoredAsideWidth(): number {
    if (typeof localStorage === 'undefined') return DEFAULT_ASIDE_WIDTH_PX;
    const raw = localStorage.getItem(ASIDE_WIDTH_STORAGE_KEY);
    if (!raw) return DEFAULT_ASIDE_WIDTH_PX;
    const n = parseInt(raw, 10);
    return Number.isFinite(n) && n >= MIN_ASIDE_WIDTH_PX ? n : DEFAULT_ASIDE_WIDTH_PX;
}

export function saveAsideWidth(width: number): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(ASIDE_WIDTH_STORAGE_KEY, String(Math.round(width)));
}
