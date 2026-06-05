import {
    INLINE_FORMATTED_TURN_TO_EOL,
    LEAKED_DM_CHAT_PREFIX
} from '../narration/formattedTurnPatterns';

/** Remove leaked chat-log prefixes and inline echoed player-turn lines. */
export function stripLeakedLlmScaffolding(text: string): string {
    if (!text) return text;

    let clean = text.replace(LEAKED_DM_CHAT_PREFIX, (match) => (match.startsWith('\n') ? '\n' : ''));
    clean = clean.replace(INLINE_FORMATTED_TURN_TO_EOL, '');

    clean = clean
        .split('\n')
        .map((line) => line.replace(/[ \t]{2,}/g, ' ').trimEnd())
        .join('\n');
    clean = clean.replace(/\n{3,}/g, '\n\n');
    return clean.trimEnd();
}
