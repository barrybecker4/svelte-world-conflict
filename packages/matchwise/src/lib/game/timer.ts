export function secsUntilEndsAt(endsAt: number | null | undefined, now = Date.now()): number {
    if (endsAt == null) return 0;
    return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function formatTimer(secs: number): string {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}

export function isTimedExpired(endsAt: number | null | undefined, now = Date.now()): boolean {
    return endsAt != null && now >= endsAt;
}
