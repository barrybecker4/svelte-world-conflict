import { stripCombatStatusBlock } from './stripCombatStatus';
import { stripDmInternalMarkers } from './stripDmInternalMarkers';
import { stripImageTagsForDisplay } from './stripImageTags';
import { stripLeakedLlmScaffolding } from './stripLeakedLlmScaffolding';
import { stripLeakedScenePromptForDisplay } from './stripLeakedScenePrompt';
import { stripSuggestedCourseOfAction } from './stripSuggestedCourseOfAction';
import { stripInventedDiceBlocks } from './stripInventedDiceBlocks';
import { normalizeDmNarrationParagraphs } from './normalizeDmNarrationParagraphs';

export type SanitizeDmNarrationOptions = {
    /** When true, only break complete sentences so streaming text does not flicker. */
    streaming?: boolean;
};

/** Remove DM-only leaks before player-facing display or persisted chat. */
export function sanitizeDmNarrationForPlayers(
    text: string,
    options?: SanitizeDmNarrationOptions
): string {
    let clean = stripImageTagsForDisplay(text);
    clean = stripCombatStatusBlock(clean);
    clean = stripDmInternalMarkers(clean);
    clean = stripLeakedLlmScaffolding(clean);
    clean = stripLeakedScenePromptForDisplay(clean);
    clean = stripInventedDiceBlocks(clean);
    clean = stripSuggestedCourseOfAction(clean);
    return normalizeDmNarrationParagraphs(clean, options);
}
