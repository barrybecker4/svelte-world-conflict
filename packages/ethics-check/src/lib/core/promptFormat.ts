/** True when the prompt is a Would-you-rather A-than-B (or A-or-B) dilemma. */
export function isWouldYouRatherPrompt(prompt: string | null | undefined): boolean {
    return /\bwould you rather\b/i.test(prompt ?? '');
}

/** Short legend for Yes/No on Would-you-rather cards. */
export const WOULD_YOU_RATHER_HINT = 'Yes = first option · No = second';
