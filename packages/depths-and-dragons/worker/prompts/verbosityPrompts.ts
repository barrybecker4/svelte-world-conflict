import type { NarrativeVerbosity } from '@dnd/game-core/game/narrativeVerbosity';

/** Short imperative placed near the very top of the system prompt so small models see it first. */
export function formatVerbosityLeadLine(verbosity: NarrativeVerbosity): string {
    switch (verbosity) {
        case 'terse':
            return 'RESPONSE STYLE: TERSE (caveman) — drop articles (a/an/the), filler (just/really/basically/actually/simply), hedging, and pleasantries. Fragments OK. Short synonyms. Keep PC names, place names, and spell/item names exact. 40–100 words. Resolve action and stop. No atmosphere, no purple prose.';
        case 'normal':
            return 'RESPONSE LENGTH: NORMAL — one to two short paragraphs, 80–180 words. Resolve the action and a brief scene reaction, then stop.';
        case 'expressive':
            return 'RESPONSE LENGTH: EXPRESSIVE — two to four paragraphs, 150–350 words. Rich atmosphere, sensory detail, and NPC voice are welcome.';
    }
}

export function formatVerbosityStyleLine(verbosity: NarrativeVerbosity): string {
    switch (verbosity) {
        case 'terse':
            return '- Caveman narration: no a/an/the; no filler (just/really/basically/actually/simply); no hedging or pleasantries. Fragments OK. Short synonyms. Keep PC names, place names, and spell/item names exact. Target 40–100 words. Lead with action; skip atmosphere and purple prose. Not: "The goblin lunges at the fighter with a rusty blade." Yes: "Goblin lunges at Fighter. Rusty blade flashes."';
        case 'normal':
            return "- One beat per turn: resolve the players' actions, a brief enemy or scene reaction, then stop. Aim for roughly 80–180 words.";
        case 'expressive':
            return '- One beat per turn, but this game prefers rich narration: 150–350 words with atmosphere, sensory detail, and NPC voice. Two to four paragraphs is appropriate when the scene warrants it.';
    }
}

/**
 * Token ceiling passed to the LLM API. Set generously so a well-formed response
 * at the target word count always finishes its last sentence without being cut off.
 * Post-processing (truncateToVerbosityLimit) enforces the soft word cap afterwards.
 */
export function verbosityMaxTokens(verbosity: NarrativeVerbosity): number {
    switch (verbosity) {
        case 'terse':
            return 500;
        case 'normal':
            return 800;
        case 'expressive':
            return 1500;
    }
}

/** Word count above which post-processing truncates at the last sentence boundary. */
function verbosityWordCap(verbosity: NarrativeVerbosity): number {
    switch (verbosity) {
        case 'terse':
            return 150;
        case 'normal':
            return 250;
        case 'expressive':
            return 500;
    }
}

/**
 * Truncate narrative text to the last complete sentence that falls within the
 * verbosity word cap. Never cuts mid-sentence. Returns the text unchanged if it
 * is already within the limit.
 */
export function truncateToVerbosityLimit(text: string, verbosity: NarrativeVerbosity): string {
    const cap = verbosityWordCap(verbosity);
    const words = text.trim().split(/\s+/);
    if (words.length <= cap) return text;

    // Search for a sentence boundary in the range [cap, cap*1.5] so we always
    // finish any sentence that started before the cap.
    const searchEnd = Math.min(words.length, Math.ceil(cap * 1.5));
    const portion = words.slice(0, searchEnd).join(' ');

    // Walk backwards to find the last sentence-ending punctuation.
    for (let i = portion.length - 1; i >= 0; i--) {
        if (portion[i] === '.' || portion[i] === '!' || portion[i] === '?') {
            // Include an optional closing quote after the punctuation.
            const end = i + 1 + (portion[i + 1] === '"' || portion[i + 1] === "'" ? 1 : 0);
            return portion.slice(0, end).trimEnd();
        }
    }

    // No sentence boundary found — return the hard-capped portion as-is.
    return portion;
}
