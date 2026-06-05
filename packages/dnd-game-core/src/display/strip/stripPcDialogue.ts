import type { CharacterSheet } from '../../types';
import { escapeRegExp } from '../../util/escapeRegExp';

const SPEECH_VERBS =
    'says|said|responds|responded|replies|replied|asks|asked|whispers|whispered|mutters|muttered|declares|declared|shouts|shouted|exclaims|exclaimed|calls out|calling out|adds|added|continues|continued|insists|insisted|offers|offered|suggests|suggested|explains|explained|remarks|remarked|interjects|interjected|pipes up|piped up';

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

function applyReplacement(
    text: string,
    pattern: RegExp,
    replacer: (match: string, ...groups: string[]) => string
): { text: string; changed: boolean } {
    const next = text.replace(pattern, replacer);
    return { text: next, changed: next !== text };
}

function stripDialogueForPcName(text: string, name: string): { text: string; changed: boolean } {
    const esc = escapeRegExp(name);
    let result = text;
    let changed = false;

    const passes: Array<{ pattern: RegExp; replacer: (match: string, ...groups: string[]) => string }> = [
        {
            pattern: new RegExp(
                `(\\b${esc}\\b(?:\\s+\\S+){0,12}?)\\s+before\\s+(?:responding|replying)\\s*,\\s*"[^"]*"`,
                'gi'
            ),
            replacer: (_match, setup: string) => ensureEndPunctuation(setup)
        },
        {
            pattern: new RegExp(
                `(\\b${esc}\\b(?:\\s+\\S+){0,10}?)\\s+(?:and\\s+)?(?:${SPEECH_VERBS})\\s*,?\\s*"[^"]*"`,
                'gi'
            ),
            replacer: (_match, setup: string) => ensureEndPunctuation(setup)
        },
        {
            pattern: new RegExp(`\\b${esc}\\s*:\\s*"[^"]*"`, 'gi'),
            replacer: (match) => match.replace(/:\s*"[^"]*"/, '')
        },
        {
            pattern: new RegExp(
                `((?:^|[.!?]\\s+)${esc}\\b[^.!?]{0,180}[.!?])\\s*"[^"]*"`,
                'gi'
            ),
            replacer: (_match, setup: string) => setup.trim()
        }
    ];

    for (const { pattern, replacer } of passes) {
        const step = applyReplacement(result, pattern, replacer);
        if (step.changed) {
            changed = true;
            result = step.text;
        }
    }

    return { text: result, changed };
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
        const step = stripDialogueForPcName(result, name);
        if (step.changed) {
            changed = true;
            result = step.text;
        }
    }

    if (!changed) return narrative;

    return cleanupStrippedText(result);
}
