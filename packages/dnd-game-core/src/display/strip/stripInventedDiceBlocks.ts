const INVENTED_DICE_LINE_RE =
    /^(?:\*?\s*)?(?:rolling for|roll(?:ing)? for (?:damage|attack|initiative)|(?:attack|damage) roll:|damage dealt:|initiative:|d20:\s*\d+|attack bonus:|total attack:|damage roll:|total damage:|\d+d\d+\s*[+=-].*damage|=\s*\d+\s*points? of damage)/i;

const INVENTED_DICE_INLINE_RE = /(?:attack|damage) roll:\s*\d+|damage dealt:\s*\d+d\d+/i;

/** Remove LLM-invented dice blocks that bypass server roll resolution. */
export function stripInventedDiceBlocks(text: string): string {
    const lines = text.split('\n');
    const kept: string[] = [];

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
            kept.push(line);
            continue;
        }
        if (INVENTED_DICE_LINE_RE.test(trimmed) || INVENTED_DICE_INLINE_RE.test(trimmed)) {
            continue;
        }
        kept.push(line);
    }

    return kept
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}
