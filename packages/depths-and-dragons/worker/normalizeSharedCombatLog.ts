const COMBAT_STATUS_HEADER = /^\s*Combat\s+Status\s*:/i;
const COMBAT_STATUS_ENTRY = /^\s*(?:You|\S[^:]*)\s*:\s*(?:HP\s*\d+\s*\/\s*\d+|Defeated)\s*$/i;

/** Remove end-of-beat Combat Status HP summary blocks from DM narration. */
export function stripCombatStatusBlock(narrative: string): string {
    const lines = narrative.split('\n');
    const out: string[] = [];
    let skipping = false;

    for (const line of lines) {
        if (COMBAT_STATUS_HEADER.test(line)) {
            skipping = true;
            continue;
        }
        if (skipping) {
            const trimmed = line.trim();
            if (trimmed === '') {
                skipping = false;
                continue;
            }
            if (COMBAT_STATUS_ENTRY.test(line)) continue;
            skipping = false;
        }
        out.push(line);
    }

    while (out.length && out[out.length - 1]!.trim() === '') out.pop();
    return out.join('\n');
}
