import type { CharacterSheet, ChatMessage } from '../src/lib/game/types';
import { stripCombatStatusBlock } from '../src/lib/game/display/stripCombatStatus';
import { stripPcDialogueFromNarrative } from '../src/lib/game/display/stripPcDialogue';
import { stripLeakedScenePromptForDisplay } from '../src/lib/game/display/stripLeakedScenePrompt';
import {
    extractNarrationAfterPromptEcho,
    stripLeakedPlayerTurnBlock
} from './stripLeakedPlayerTurnBlock';
import { trimRepetitiveNarrative } from './trimRepetitiveNarrative';

const MIN_NARRATION_CHARS = 24;
const PROMPT_LEAK_MARKER = /RELEVANT RULES:|RECENT CHAT:|PLAYER TURN\(S\):/;

function postProcessNarrative(
    text: string,
    options: {
        userBatch: ChatMessage[];
        sheets: Record<string, CharacterSheet>;
        presentSlots: number[];
        recentPlayerSlots: number[];
    }
): string {
    const stripped = stripLeakedPlayerTurnBlock(text, options.userBatch, options.sheets);
    const withoutPcDialogue = stripPcDialogueFromNarrative(stripped, options.sheets, options.presentSlots);
    return stripLeakedScenePromptForDisplay(
        stripCombatStatusBlock(trimRepetitiveNarrative(withoutPcDialogue))
    );
}

function looksLikePromptOnlyEcho(text: string): boolean {
    if (!PROMPT_LEAK_MARKER.test(text)) return false;
    const withoutHeaders = text
        .split('\n')
        .filter(
            (line) =>
                !/^(PLAYER TURN\(S\):|RELEVANT RULES:|RECENT CHAT:)\s*$/.test(line.trim()) &&
                !/^\[[^\]]+\/\s*(speech|action|ooc)\]\s*/.test(line.trim())
        )
        .join('\n')
        .trim();
    return withoutHeaders.length < MIN_NARRATION_CHARS;
}

/** Prefer narration over leaked rules/chat lines when choosing among candidates. */
function narrationQualityScore(text: string): number {
    let score = text.length;
    if (PROMPT_LEAK_MARKER.test(text)) score -= 800;
    for (const line of text.split('\n')) {
        const t = line.trim();
        if (!t) continue;
        if (/^\[SRD/i.test(t)) score -= 120;
        if (/^\[DM\s/i.test(t)) score -= 80;
        if (/^\[[^\]]+\/\s*(speech|action|ooc)\]\s*/.test(t)) score -= 150;
    }
    return score;
}

function narrationCandidates(
    raw: string,
    options: {
        userBatch: ChatMessage[];
        sheets: Record<string, CharacterSheet>;
        presentSlots: number[];
        recentPlayerSlots: number[];
    }
): string[] {
    const { userBatch, sheets } = options;
    const out: string[] = [];
    const push = (t: string) => {
        const s = t.trim();
        if (s.length >= MIN_NARRATION_CHARS) out.push(s);
    };

    push(extractNarrationAfterPromptEcho(raw, userBatch, sheets));
    push(stripLeakedPlayerTurnBlock(raw, userBatch, sheets));
    push(
        raw
            .split('\n')
            .filter((line) => !/^(PLAYER TURN\(S\):|RELEVANT RULES:|RECENT CHAT:)\s*$/.test(line.trim()))
            .join('\n')
    );
    if (!looksLikePromptOnlyEcho(raw)) push(raw);

    return out;
}

export function finalizeDmNarrative(
    rawNarrative: string,
    options: {
        userBatch: ChatMessage[];
        sheets: Record<string, CharacterSheet>;
        presentSlots: number[];
        recentPlayerSlots: number[];
    }
): string {
    const raw = rawNarrative.trim();
    if (!raw) {
        throw new Error('DM returned no narration. Try sending again.');
    }

    let best = '';
    let bestScore = -Infinity;
    for (const candidate of narrationCandidates(raw, options)) {
        const processed = postProcessNarrative(candidate, options);
        if (processed.length < MIN_NARRATION_CHARS || looksLikePromptOnlyEcho(processed)) continue;
        const score = narrationQualityScore(processed);
        if (score > bestScore) {
            bestScore = score;
            best = processed;
        }
    }

    if (best.length >= MIN_NARRATION_CHARS) {
        return best;
    }

    if (looksLikePromptOnlyEcho(raw)) {
        throw new Error(
            'DM returned no narration (the model echoed the player prompt instead of replying). Try sending again.'
        );
    }
    throw new Error('DM returned no usable narration after processing. Try sending again.');
}
