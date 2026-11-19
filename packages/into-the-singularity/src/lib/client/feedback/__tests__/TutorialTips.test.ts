import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('#lib/client/stores/clientStorage.js', () => ({
    hasInstructionBeenShown: vi.fn(),
    markInstructionAsShown: vi.fn()
}));

import { hasInstructionBeenShown } from '#lib/client/stores/clientStorage.js';
import { getTutorialTips } from '../TutorialTips';

describe('getTutorialTips', () => {
    beforeEach(() => {
        vi.mocked(hasInstructionBeenShown).mockReturnValue(false);
    });

    it('prefers first black swan over first policy vote', () => {
        const tips = getTutorialTips('allocate', true, false, {
            hasBlackSwanPending: true,
            isFirstBlackSwan: true,
            isFirstPolicyVote: true
        });
        expect(tips).toHaveLength(1);
        expect(tips[0].id).toBe('its_tip_first_black_swan');
    });

    it('prefers first policy vote over generic policy vote and page tips', () => {
        const tips = getTutorialTips('allocate', true, false, {
            isFirstPolicyVote: true
        });
        expect(tips).toHaveLength(1);
        expect(tips[0].id).toBe('its_tip_first_policy_vote');
    });

    it('shows generic policy vote when not first policy vote', () => {
        const tips = getTutorialTips('dashboard', true, false, {
            isFirstPolicyVote: false
        });
        expect(tips).toHaveLength(1);
        expect(tips[0].id).toBe('its_tip_policy_vote');
    });

    it('shows deal tip when no policy tip applies', () => {
        const tips = getTutorialTips('dashboard', false, true, {});
        expect(tips).toHaveLength(1);
        expect(tips[0].id).toBe('its_tip_deal_pending');
    });

    it('falls through to page tip when no pending crisis or vote', () => {
        const tips = getTutorialTips('research', false, false, {});
        expect(tips).toHaveLength(1);
        expect(tips[0].id).toBe('its_tip_research');
    });

    it('returns empty when all instructions already shown', () => {
        vi.mocked(hasInstructionBeenShown).mockReturnValue(true);
        expect(getTutorialTips('research', false, false, {})).toEqual([]);
    });

    it('does not show black swan tip when not first black swan', () => {
        const tips = getTutorialTips('allocate', false, false, {
            hasBlackSwanPending: true,
            isFirstBlackSwan: false
        });
        expect(tips[0]?.id).toBe('its_tip_allocate_first');
    });
});
