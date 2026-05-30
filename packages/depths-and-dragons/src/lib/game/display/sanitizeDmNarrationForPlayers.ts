import { stripCombatStatusBlock } from './stripCombatStatus';
import { stripDmInternalMarkers } from './stripDmInternalMarkers';
import { stripImageTagsForDisplay } from './stripImageTags';
import { stripLeakedScenePromptForDisplay } from './stripLeakedScenePrompt';
import { stripSuggestedCourseOfAction } from './stripSuggestedCourseOfAction';

/** Remove DM-only leaks before player-facing display or persisted chat. */
export function sanitizeDmNarrationForPlayers(text: string): string {
    let clean = stripImageTagsForDisplay(text);
    clean = stripCombatStatusBlock(clean);
    clean = stripDmInternalMarkers(clean);
    clean = stripLeakedScenePromptForDisplay(clean);
    return stripSuggestedCourseOfAction(clean);
}
