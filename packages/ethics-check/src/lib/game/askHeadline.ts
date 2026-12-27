export interface AskHeadline {
    /** Text before the highlighted Reply. */
    before: string;
    /** Text after the highlighted Reply. */
    after: string;
}

/**
 * Headline for the Asking player. It reads as `before` + Reply + `after`.
 * `soleTargetName` is the only player who can be asked, or null when there is a choice.
 */
export function askHeadline(soleTargetName: string | null, handCount: number): AskHeadline {
    const oneCard = handCount === 1;
    if (soleTargetName !== null) {
        return oneCard
            ? { before: `Would ${soleTargetName} say `, after: ' to this?' }
            : { before: `Pick one ${soleTargetName} would say `, after: ' to.' };
    }
    return oneCard
        ? { before: 'Who would say ', after: ' to this?' }
        : { before: 'Which one could get you a ', after: '?' };
}
