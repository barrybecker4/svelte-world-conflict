import { describe, it, expect } from 'vitest';
import type { GameEvent } from '$lib/game/types';
import { buildHumanityWipeoutExplanation } from '../humanityWipeoutExplanation';

const t = new Date('2040-01-01');

function logEvent(
    type: GameEvent['type'],
    eventId: string,
    title: string,
    description: string
): GameEvent {
    return {
        id: 'evt-1',
        type,
        timestamp: t,
        title,
        description,
        data: { eventId }
    };
}

describe('buildHumanityWipeoutExplanation', () => {
    it('uses nuclear_war_extinction log entry title and description', () => {
        const log: GameEvent[] = [
            logEvent(
                'black_swan',
                'nuclear_war_extinction',
                'Nuclear War Extinction',
                'Total nuclear war wipes out all life on Earth. The game ends immediately.'
            )
        ];
        const out = buildHumanityWipeoutExplanation(log, {});
        expect(out).toContain('Nuclear War Extinction');
        expect(out).toContain('Total nuclear war');
        expect(out).not.toContain('No winner remained');
    });

    it('uses prior narrative black_swan as cause before humanity_wipeout', () => {
        const log: GameEvent[] = [
            logEvent(
                'black_swan',
                'alien_war',
                'Alien War',
                'Full-scale conflict with the alien visitors. Humanity fights for survival against overwhelming technology.'
            ),
            logEvent(
                'black_swan',
                'humanity_wipeout',
                'Humanity Wiped Out',
                'A catastrophic event wipes out humanity. The game ends immediately.'
            )
        ];
        const out = buildHumanityWipeoutExplanation(log, {});
        expect(out).toContain('Full-scale conflict with the alien visitors');
        expect(out).toContain('No winner remained');
        expect(out).not.toContain('A catastrophic event wipes out humanity');
    });

    it('falls back to occurredEventIds + catalog when log has no precursor', () => {
        const log: GameEvent[] = [
            logEvent(
                'black_swan',
                'humanity_wipeout',
                'Humanity Wiped Out',
                'A catastrophic event wipes out humanity. The game ends immediately.'
            )
        ];
        const out = buildHumanityWipeoutExplanation(log, {
            occurredEventIds: ['nuclear_war_limited', 'ai_singularity_crisis']
        });
        expect(out).toContain('Frontier systems cross from tool to competitor');
        expect(out).toContain('No winner remained');
    });

    it('returns deterministic generic copy when nothing else applies', () => {
        const a = buildHumanityWipeoutExplanation([], { variantSalt: 'game-xyz' });
        const b = buildHumanityWipeoutExplanation([], { variantSalt: 'game-xyz' });
        expect(a).toBe(b);
        expect(a.length).toBeGreaterThan(80);
        expect(/compounding|institutions|timeline/i.test(a)).toBe(true);
    });

    it('ignores game_end entries when scanning for terminal extinction', () => {
        const log: GameEvent[] = [
            logEvent(
                'black_swan',
                'alien_war',
                'Alien War',
                'Full-scale conflict with the alien visitors.'
            ),
            logEvent('black_swan', 'humanity_wipeout', 'Humanity Wiped Out', 'Generic.'),
            {
                id: 'end',
                type: 'game_end',
                timestamp: t,
                title: 'Game ended',
                description: 'Done',
                data: { endReason: 'humanity_wipeout' }
            }
        ];
        const out = buildHumanityWipeoutExplanation(log, {});
        expect(out).toContain('Full-scale conflict');
    });
});
