import { describe, expect, it } from 'vitest';
import { assignSlotClaim, createNewGameRecord } from './gameRecord';
import { getLeaderboardStandings } from './leaderboard';
import { getStudentSlotIndices } from './mastery';
import type { SubSkill } from './types';

const subSkills: SubSkill[] = [
    { id: 'a', name: 'A', description: 'Skill A', order: 1 },
    { id: 'b', name: 'B', description: 'Skill B', order: 2 }
];

describe('getLeaderboardStandings', () => {
    it('ranks mastered students first by masteredAt, then by overall mastery', () => {
        const game = createNewGameRecord({
            gameId: 'g1',
            hostUserId: 'host',
            hostName: 'Teacher',
            hostClaimId: 'host-claim',
            topic: 'Arithmetic',
            subSkills,
            teacherStyle: 'neutral',
            masteryThreshold: 80,
            showPeerProgress: true,
            imageGenerationEnabled: false,
            maxStudents: 3,
            studentInviteToken: 's',
            observerInviteToken: 'o',
            now: 1_000_000
        });

        const [s0, s1, s2] = getStudentSlotIndices(game);
        for (const slot of [s0, s1, s2]) {
            assignSlotClaim(game, slot!, `c-${slot}`);
        }

        // Sparse players array: name resolved by slotIndex, not array index
        game.players = [
            { slotIndex: 0, name: 'Host' },
            { slotIndex: s2!, name: 'Late' },
            { slotIndex: s0!, name: 'Early' },
            { slotIndex: s1!, name: 'High%' }
        ];

        game.mq.studentStates[String(s0!)]!.overallMastery = 50;
        game.mq.studentStates[String(s0!)]!.masteredAt = 200;
        game.mq.studentStates[String(s1!)]!.overallMastery = 99;
        game.mq.studentStates[String(s2!)]!.overallMastery = 40;
        game.mq.studentStates[String(s2!)]!.masteredAt = 100;

        const standings = getLeaderboardStandings(game);
        expect(standings.map(s => s.name)).toEqual(['Late', 'Early', 'High%']);
        expect(standings.map(s => s.rank)).toEqual([1, 2, 3]);
    });

    it('falls back to Student N when player name is empty', () => {
        const game = createNewGameRecord({
            gameId: 'g1',
            hostUserId: 'host',
            hostName: 'Teacher',
            hostClaimId: 'host-claim',
            topic: 'Arithmetic',
            subSkills,
            teacherStyle: 'neutral',
            masteryThreshold: 80,
            showPeerProgress: true,
            imageGenerationEnabled: false,
            maxStudents: 1,
            studentInviteToken: 's',
            observerInviteToken: 'o',
            now: 1_000_000
        });
        const [slot] = getStudentSlotIndices(game);
        const player = game.players.find(p => p.slotIndex === slot);
        player!.name = '';
        const [standing] = getLeaderboardStandings(game);
        expect(standing?.name).toBe(`Student ${slot! + 1}`);
    });
});
