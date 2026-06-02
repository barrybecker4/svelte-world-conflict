/** Player-turn lines the LLM echoes: [Name (race class, slot N) / kind] or <...> variants. */
export const FORMATTED_TURN_KIND = '(?:speech|action|ooc)';

/** Line starts with a formatted player turn (square or angle brackets). */
export const FORMATTED_TURN_LINE_START = new RegExp(
    `^[<\\[][^>\\]]+?\\/\\s*${FORMATTED_TURN_KIND}\\s*[>\\]]\\s*`,
    'i'
);

/** Inline formatted turn through end of line (model echo mid-paragraph). */
export const INLINE_FORMATTED_TURN_TO_EOL = new RegExp(
    `\\s*[<\\[][^>\\]]+?\\/\\s*${FORMATTED_TURN_KIND}\\s*[>\\]]\\s*[^\\n]*`,
    'gi'
);

/** Leaked RECENT CHAT history prefix copied into narration. */
export const LEAKED_DM_CHAT_PREFIX = /(?:^|\n)\[DM\s*\/\s*\w+\]\s*/g;

export function isFormattedTurnLine(line: string): boolean {
    return FORMATTED_TURN_LINE_START.test(line.trim());
}
