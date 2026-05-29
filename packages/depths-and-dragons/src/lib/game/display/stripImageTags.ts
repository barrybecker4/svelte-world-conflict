const BARE_PROMPT_JSON_LINE = /^\s*\{["']?prompt["']?\s*:/i;

/** Remove DM image directives from text shown in the chat UI (streaming or stored). */
export function stripImageTagsForDisplay(text: string): string {
    if (!text) return text;
    let clean = text.replace(/<IMAGE>\s*[\s\S]*?\s*<\/IMAGE>/gi, '');
    clean = clean.replace(/<IMAGE>[\s\S]*?(?:<\/IMAGE>|$)/gi, '');
    clean = clean
        .split('\n')
        .filter((line) => !/^\s*<IMAGE>/i.test(line) && !BARE_PROMPT_JSON_LINE.test(line))
        .join('\n');
    return clean.replace(/\n{3,}/g, '\n\n').trimEnd();
}
