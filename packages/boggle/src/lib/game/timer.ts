export function secsUntilPhaseEnd(phaseEndsAt: number | undefined, now = Date.now()): number {
    if (!phaseEndsAt) return 0;
    return Math.max(0, Math.ceil((phaseEndsAt - now) / 1000));
}

export function formatTimer(secs: number): string {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}
