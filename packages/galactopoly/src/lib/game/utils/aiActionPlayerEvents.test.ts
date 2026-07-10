import { describe, expect, it } from 'vitest';
import { aiActionToPlayerEvent, aiActionsToPlayerEvents, resolveAiActionEventType } from './aiActionPlayerEvents';

describe('aiActionPlayerEvents', () => {
    describe('resolveAiActionEventType', () => {
        it('maps bankruptcy actions', () => {
            expect(
                resolveAiActionEventType({
                    type: 'bankrupt',
                    message: 'AI went bankrupt after landing on Mars.'
                })
            ).toBe('bankrupt');
        });

        it('maps pay-rent actions', () => {
            expect(
                resolveAiActionEventType({
                    type: 'pay-rent',
                    message: 'AI pays 200 credits in rent.'
                })
            ).toBe('pay-rent');
        });

        it('maps lottery none actions', () => {
            expect(
                resolveAiActionEventType({
                    type: 'none',
                    message: 'AI collects 500 credits from the Lottery.'
                })
            ).toBe('lottery');
        });

        it('maps land-on actions', () => {
            expect(
                resolveAiActionEventType({
                    type: 'land-on',
                    message: 'Rival AI lands on Mars.'
                })
            ).toBe('land-on');
        });

        it('maps none actions with lands on phrasing', () => {
            expect(
                resolveAiActionEventType({
                    type: 'none',
                    message: 'Rival AI lands on Mars.'
                })
            ).toBe('land-on');
        });

        it('maps roll-dice none actions', () => {
            expect(
                resolveAiActionEventType({
                    type: 'none',
                    message: 'AI rolls 3 and 4 (total: 7)'
                })
            ).toBe('roll-dice');
        });

        it('maps hyperwarp-pass none actions', () => {
            expect(
                resolveAiActionEventType({
                    type: 'none',
                    message: 'AI passes Hyperwarp and collects 200 credits'
                })
            ).toBe('hyperwarp-pass');
        });
    });

    describe('aiActionsToPlayerEvents', () => {
        it('creates events for loggable AI actions', () => {
            const events = aiActionsToPlayerEvents(1, 'Rival AI', 'rocket', [
                { type: 'land-on', message: 'Rival AI lands on Mars.' },
                { type: 'none', message: 'Rival AI rolled 2 and 3 (5)' },
                {
                    type: 'bankrupt',
                    message:
                        'Rival AI went bankrupt after landing on Mars. The rent was 500 credits, but they only had 10 credits. All their properties are returned to the bank.'
                }
            ]);

            expect(events).toHaveLength(3);
            expect(events[0]?.eventType).toBe('land-on');
            expect(events[1]?.eventType).toBe('roll-dice');
            expect(events[2]?.eventType).toBe('bankrupt');
        });

        it('maps roll-dice for rolled messages via aiActionToPlayerEvent', () => {
            expect(
                aiActionToPlayerEvent(0, 'P0', 'rocket', {
                    type: 'none',
                    message: 'P0 rolled 1 and 1 (2) — doubles!'
                })?.eventType
            ).toBe('roll-dice');
        });
    });
});
