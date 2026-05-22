import { stripCombatStatusBlock } from './stripCombatStatus';
import { stripImageTagsForDisplay } from './stripImageTags';

/** Strip DM-only directives (image tags, combat stat blocks) before showing in chat. */
export function stripDmNarrationForDisplay(text: string): string {
    return stripCombatStatusBlock(stripImageTagsForDisplay(text));
}
