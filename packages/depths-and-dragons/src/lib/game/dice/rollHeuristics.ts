import type { PlannedRoll } from './resolveRolls';

export const ATTACK_VERB_RE =
    /\b(attack|attacks|attacking|swing|swings|swinging|strike|strikes|striking|stab|stabs|stabbing|shoot|shoots|shooting|fire|fires|firing|slash|slashes|slashing|hit|hits|hitting|charge|charges|charging)\b/i;

export function nextRollId(existing: PlannedRoll[]): string {
    let max = 0;
    for (const r of existing) {
        const m = /^r(\d+)$/i.exec(r.id);
        if (m) max = Math.max(max, Number.parseInt(m[1]!, 10));
    }
    return `r${max + 1}`;
}
