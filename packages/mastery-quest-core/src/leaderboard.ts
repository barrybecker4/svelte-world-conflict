import type { MasteryQuestGameRecord, StudentStanding } from './types';
import { getStudentSlotIndices } from './mastery';

function compareStandings(a: StudentStanding, b: StudentStanding): number {
    if (a.masteredAt && b.masteredAt) return a.masteredAt - b.masteredAt;
    if (a.masteredAt) return -1;
    if (b.masteredAt) return 1;
    return b.overallMastery - a.overallMastery;
}

export function getLeaderboardStandings(game: MasteryQuestGameRecord): StudentStanding[] {
    const studentSlots = getStudentSlotIndices(game);

    const standings = studentSlots.map(slotIndex => {
        const state = game.mq.studentStates[String(slotIndex)];
        const player = game.players.find(p => p.slotIndex === slotIndex);
        return {
            slotIndex,
            name: player?.name || `Student ${slotIndex + 1}`,
            overallMastery: state?.overallMastery ?? 0,
            masteredAt: state?.masteredAt,
            rank: 0
        };
    });

    standings.sort(compareStandings);
    return standings.map((s, i) => ({ ...s, rank: i + 1 }));
}
