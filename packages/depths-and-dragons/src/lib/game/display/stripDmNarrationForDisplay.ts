import { stripCombatStatusBlock } from './stripCombatStatus';
import { stripImageTagsForDisplay } from './stripImageTags';
import { stripLeakedScenePromptForDisplay } from './stripLeakedScenePrompt';

/** Strip DM-only directives (image tags, combat stat blocks) before showing in chat. */
export function stripDmNarrationForDisplay(text: string): string {
    return stripLeakedScenePromptForDisplay(
        stripCombatStatusBlock(stripImageTagsForDisplay(text))
    );
}
