import { writable, get } from 'svelte/store';
import {
    getTutorialTips,
    markTooltipAsShown,
    type TutorialTipData,
    type TutorialTipsContext
} from './TutorialTips';

/**
 * Coordinates contextual tutorial tooltip display.
 * Updates tooltips when game context (page, policy vote, deal, onboarding) changes.
 */
export class TutorialCoordinator {
    private tipsStore = writable<TutorialTipData[]>([]);

    getTipsStore() {
        return this.tipsStore;
    }

    updateTooltips(
        currentPage: string,
        hasPolicyVotePending: boolean,
        hasDealPending: boolean,
        context?: TutorialTipsContext
    ): void {
        const tips = getTutorialTips(currentPage, hasPolicyVotePending, hasDealPending, context);
        this.tipsStore.set(tips);
    }

    dismissTooltip(tipId: string): void {
        markTooltipAsShown(tipId);
        const current = get(this.tipsStore);
        this.tipsStore.set(current.filter((t) => t.id !== tipId));
    }
}
