import { stripCombatStatusBlock } from '../strip/stripCombatStatus';
import { stripDmInternalMarkers } from '../strip/stripDmInternalMarkers';
import { stripImageTagsForDisplay } from '../strip/stripImageTags';
import { stripLeakedLlmScaffolding } from '../strip/stripLeakedLlmScaffolding';
import { stripLeakedScenePromptForDisplay } from '../strip/stripLeakedScenePrompt';
import { stripSuggestedCourseOfAction } from '../strip/stripSuggestedCourseOfAction';
import { stripInventedDiceBlocks } from '../strip/stripInventedDiceBlocks';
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
