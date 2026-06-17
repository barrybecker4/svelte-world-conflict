import type { MasteryQuestGameRecord, StudentStanding } from './types';
import { getStudentSlotIndices } from './mastery';

export function getLeaderboardStandings(game: MasteryQuestGameRecord): StudentStanding[] {
    const studentSlots = getStudentSlotIndices(game);

    const standings = studentSlots.map((slotIndex) => {
        const state = game.mq.studentStates[String(slotIndex)];
        const player = game.players[slotIndex];
        return {
            slotIndex,
            name: player?.name ?? `Student ${slotIndex + 1}`,
            overallMastery: state?.overallMastery ?? 0,
            masteredAt: state?.masteredAt
        };
    });

    standings.sort((a, b) => {
        if (a.masteredAt && b.masteredAt) return a.masteredAt - b.masteredAt;
        if (a.masteredAt) return -1;
        if (b.masteredAt) return 1;
        return b.overallMastery - a.overallMastery;
    });

    return standings.map((s, i) => ({ ...s, rank: i + 1 }));
}
