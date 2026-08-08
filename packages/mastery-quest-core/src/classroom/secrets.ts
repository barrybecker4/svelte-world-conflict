import type { MasteryQuestGameRecord, PlayerRole } from '../types';
import { claimedSlotKeys } from './claims';

export function resolveInviteToken(game: MasteryQuestGameRecord, token: string): PlayerRole | null {
    if (token === game.studentInviteToken) return 'student';
    if (token === game.observerInviteToken) return 'observer';
    return null;
}

/** Public claim keys without UUIDs — safe for client payloads. */
export function claimedSlotsFrom(game: MasteryQuestGameRecord): string[] {
    return claimedSlotKeys(game);
}

/** Strip secrets unsafe for student clients. */
export function stripInviteSecretsForStudent(game: MasteryQuestGameRecord): MasteryQuestGameRecord {
    return {
        ...game,
        studentInviteToken: '',
        observerInviteToken: '',
        slotClaims: undefined,
        claimedSlots: claimedSlotsFrom(game)
    };
}
