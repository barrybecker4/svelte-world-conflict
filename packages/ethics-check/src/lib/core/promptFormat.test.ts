import { describe, expect, it } from 'vitest';
import { isWouldYouRatherPrompt, WOULD_YOU_RATHER_HINT } from './promptFormat';

describe('isWouldYouRatherPrompt', () => {
    it('detects Would you rather stems', () => {
        expect(
            isWouldYouRatherPrompt(
                'Would you rather skip the service than miss the work opportunity?'
            )
        ).toBe(true);
        expect(
            isWouldYouRatherPrompt(
                'A hard choice. Would you rather keep the cash and mail the cards than return everything in person?'
            )
        ).toBe(true);
    });

    it('rejects Do you / Should you prompts', () => {
        expect(isWouldYouRatherPrompt('Do you tell them the truth?')).toBe(false);
        expect(isWouldYouRatherPrompt('Should you wake them?')).toBe(false);
        expect(isWouldYouRatherPrompt(null)).toBe(false);
        expect(isWouldYouRatherPrompt('')).toBe(false);
    });

    it('exposes a stable hint string', () => {
        expect(WOULD_YOU_RATHER_HINT.toLowerCase()).toContain('yes');
        expect(WOULD_YOU_RATHER_HINT.toLowerCase()).toContain('no');
        expect(WOULD_YOU_RATHER_HINT.toLowerCase()).toContain('first');
        expect(WOULD_YOU_RATHER_HINT.toLowerCase()).toContain('second');
    });
});
