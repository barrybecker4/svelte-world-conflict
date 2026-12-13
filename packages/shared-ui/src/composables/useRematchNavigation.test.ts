import { describe, expect, it } from 'vitest';
import { buildRematchWaitingText, REMATCH_WAITING_TEXT } from './useRematchNavigation.svelte';

describe('buildRematchWaitingText', () => {
    it('returns default copy when no reserved rematch seats remain', () => {
        expect(
            buildRematchWaitingText({
                pendingConfiguration: {
                    playerSlots: [{ type: 'Set' }, { type: 'Open' }, { type: 'AI' }]
                }
            })
        ).toBe(REMATCH_WAITING_TEXT);
    });

    it('names a single peer still deciding', () => {
        expect(
            buildRematchWaitingText({
                pendingConfiguration: {
                    playerSlots: [{ type: 'Set' }, { type: 'Open', reservedFor: 'Alex' }]
                }
            })
        ).toBe(
            'Waiting for Alex. Rematch starts automatically when every player is here. The host can also start early.'
        );
    });

    it('lists multiple deciding peers', () => {
        expect(
            buildRematchWaitingText({
                pendingConfiguration: {
                    playerSlots: [
                        { type: 'Set' },
                        { type: 'Open', reservedFor: 'Alex' },
                        { type: 'Open', reservedFor: 'Sam' },
                        { type: 'Open', reservedFor: 'Pat' }
                    ]
                }
            })
        ).toBe(
            'Waiting for Alex, Sam and Pat. Rematch starts automatically when every player is here. The host can also start early.'
        );
    });
});
