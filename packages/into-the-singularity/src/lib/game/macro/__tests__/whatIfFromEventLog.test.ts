import { describe, expect, it } from 'vitest';
import { tryWhatIfFromEventLog } from '../whatIfFromEventLog';

describe('tryWhatIfFromEventLog', () => {
    it('returns extinction copy when humanity wipes out', () => {
        const line = tryWhatIfFromEventLog({
            eventLog: [],
            endReason: 'humanity_wipeout',
            variantSalt: 'a'
        });
        expect(/cascade|crisis ordering/i.test(line!)).toBe(true);
    });

    it('returns nuclear-themed line when eventId references nuclear', () => {
        const line = tryWhatIfFromEventLog({
            eventLog: [
                {
                    id: '1',
                    type: 'world_event',
                    timestamp: new Date(),
                    title: '',
                    description: '',
                    data: { eventId: 'nuclear_exchange' }
                }
            ],
            variantSalt: 'b'
        });
        expect(/nuclear|deterrence|escalation/i.test(line!)).toBe(true);
    });

    it('references last policy question text when present', () => {
        const line = tryWhatIfFromEventLog({
            eventLog: [
                {
                    id: 'p1',
                    type: 'policy_resolved',
                    timestamp: new Date(),
                    title: 'Q YES',
                    description: '',
                    data: {
                        questionText: 'Ban autonomous weapons in civilian cities?',
                        outcome: 'yes'
                    }
                }
            ],
            variantSalt: 'c'
        });
        expect(line).not.toBeNull();
        expect(line!).toContain('Ban autonomous weapons');
        expect(line!.toUpperCase()).toContain('YES');
    });

    it('returns null when log is empty and no extinction flags', () => {
        expect(
            tryWhatIfFromEventLog({
                eventLog: [],
                variantSalt: 'd'
            })
        ).toBeNull();
    });
});
