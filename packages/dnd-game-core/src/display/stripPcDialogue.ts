import type { CharacterSheet } from '../types';

const SPEECH_VERBS =
    'says|said|responds|responded|replies|replied|asks|asked|whispers|whispered|mutters|muttered|declares|declared|shouts|shouted|exclaims|exclaimed|calls out|calling out|adds|added|continues|continued|insists|insisted|offers|offered|suggests|suggested|explains|explained|remarks|remarked|interjects|interjected|pipes up|piped up';

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function trimSpeechSetup(setup: string): string {
    return setup
        .replace(/\s+(?:and|then)\s*$/i, '')
        .replace(/,\s*$/, '')
        .trim();
}

function ensureEndPunctuation(setup: string): string {
    const trimmed = trimSpeechSetup(setup);
    if (!trimmed) return trimmed;
    if (/[.!?]$/.test(trimmed)) return trimmed;
    return `${trimmed}.`;
}

function cleanupStrippedText(text: string): string {
    return text
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((line) =>
            line
                .replace(/[^\S\n]{2,}/g, ' ')
                .replace(/\s+\./g, '.')
                .replace(/\.\s*\./g, '.')
                .replace(/\s+([,.!?])/g, '$1')
                .trimEnd()
        )
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function pcNamesFromSheets(
    sheets: Record<string, CharacterSheet>,
    presentSlots: number[]
): string[] {
    return [
        ...new Set(
            presentSlots
                .map((slot) => sheets[String(slot)]?.name?.trim())
                .filter((name): name is string => Boolean(name))
        )
    ];
}

/** Remove quoted dialogue the DM invented for player characters. NPC/monster speech is kept. */
export function stripPcDialogueFromNarrative(
    narrative: string,
    sheets: Record<string, CharacterSheet>,
    presentSlots: number[]
): string {
    const pcNames = pcNamesFromSheets(sheets, presentSlots);
    if (!narrative || pcNames.length === 0) return narrative;

    let result = narrative;
    let changed = false;
    for (const name of pcNames) {
        const esc = escapeRegex(name);

        const beforeSpeech = new RegExp(
            `(\\b${esc}\\b(?:\\s+\\S+){0,12}?)\\s+before\\s+(?:responding|replying)\\s*,\\s*"[^"]*"`,
            'gi'
        );
        const beforeSpeechNext = result.replace(beforeSpeech, (_match, setup: string) =>
            ensureEndPunctuation(setup)
        );
        if (beforeSpeechNext !== result) {
            changed = true;
            result = beforeSpeechNext;
        }

        const verbSpeech = new RegExp(
            `(\\b${esc}\\b(?:\\s+\\S+){0,10}?)\\s+(?:and\\s+)?(?:${SPEECH_VERBS})\\s*,?\\s*"[^"]*"`,
            'gi'
        );
        const verbSpeechNext = result.replace(verbSpeech, (_match, setup: string) =>
            ensureEndPunctuation(setup)
        );
        if (verbSpeechNext !== result) {
            changed = true;
            result = verbSpeechNext;
        }

        const colonSpeech = new RegExp(`\\b${esc}\\s*:\\s*"[^"]*"`, 'gi');
        const colonSpeechNext = result.replace(colonSpeech, (match) =>
            match.replace(/:\s*"[^"]*"/, '')
        );
        if (colonSpeechNext !== result) {
            changed = true;
            result = colonSpeechNext;
        }

        // Fallback: quote on the sentence immediately following a sentence that starts
        // with a PC name (e.g., `Bar clears his throat. "..."`).
        const followupSpeech = new RegExp(
            `((?:^|[.!?]\\s+)${esc}\\b[^.!?]{0,180}[.!?])\\s*"[^"]*"`,
            'gi'
        );
        const followupSpeechNext = result.replace(followupSpeech, (_match, setup: string) =>
            setup.trim()
        );
        if (followupSpeechNext !== result) {
            changed = true;
            result = followupSpeechNext;
        }
    }

    if (!changed) return narrative;

    return cleanupStrippedText(result);
}
