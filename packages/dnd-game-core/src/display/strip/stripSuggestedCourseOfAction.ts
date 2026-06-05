import { FORMATTED_TURN_LINE_START, isFormattedTurnLine } from '../narration/formattedTurnPatterns';

const SUGGESTED_ACTIONS_HEADER =
    /^(courses? of action|suggested actions?|possible (courses of )?action|what you could do):?\s*$/i;

/** Remove DM-invented suggested actions (not echoed player turns). */
export function stripSuggestedCourseOfAction(text: string, echoLines: string[] = []): string {
    const lines = text.split('\n');
    const headerIdx = lines.findIndex((line) => SUGGESTED_ACTIONS_HEADER.test(line.trim()));
    let kept = headerIdx >= 0 ? lines.slice(0, headerIdx) : [...lines];

    const hasNarration = kept.some((line) => {
        const t = line.trim();
        return t && !isFormattedTurnLine(t);
    });
    if (!hasNarration) {
        return kept.join('\n').trimEnd();
    }

    while (kept.length > 0) {
        const last = kept[kept.length - 1]!.trim();
        if (!last) {
            kept.pop();
            continue;
        }
        if (FORMATTED_TURN_LINE_START.test(last) && !echoLines.includes(last)) {
            kept.pop();
            continue;
        }
        break;
    }

    return kept.join('\n').trimEnd();
}
