export function secsUntilTurnEnd(turnEndsAt: number | null | undefined, now = Date.now()): number {
    if (turnEndsAt == null) return 0;
    return Math.max(0, Math.ceil((turnEndsAt - now) / 1000));
}

export function formatTimer(secs: number): string {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}
