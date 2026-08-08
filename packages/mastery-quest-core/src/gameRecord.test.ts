import { describe, expect, it } from 'vitest';
import {
    activateOnFirstStudent,
    applyExpiration,
    assignSlotClaim,
    canJoinAsObserver,
    canJoinAsStudent,
    clampExpirationDays,
    clampMaxStudents,
    createNewGameRecord,
    derivedMaxObservers,
    findFirstUnclaimedObserverSlot,
    GRACE_PERIOD_MS,
    hasOpenStudentSeat,
    isListedInPublicLobby,
    isPastGrace,
    isSlotClaimed,
    MAX_STUDENTS,
    MIN_STUDENTS,
    resolveInviteToken,
    stripInviteSecretsForStudent
} from './gameRecord';
import { getStudentSlotIndices } from './mastery';
import type { MasteryQuestGameRecord, SubSkill } from './types';

function firstUnclaimedStudent(game: MasteryQuestGameRecord): number {
    return getStudentSlotIndices(game).find(slot => !isSlotClaimed(game, slot)) ?? -1;
}

const subSkills: SubSkill[] = [
    { id: 'a', name: 'A', description: 'Skill A', order: 1 },
    { id: 'b', name: 'B', description: 'Skill B', order: 2 }
];

function makeGame(overrides: Partial<Parameters<typeof createNewGameRecord>[0]> = {}) {
    return createNewGameRecord({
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
        visibility: 'private',
        expirationDays: 7,
        studentInviteToken: 'student-token',
        observerInviteToken: 'observer-token',
        now: 1_000_000,
        ...overrides
    });
}

describe('classroom gameRecord', () => {
    it('creates host as observer slot 0 with derived observer capacity', () => {
        const game = makeGame({ maxStudents: 4 });
        expect(game.maxStudents).toBe(4);
        expect(game.maxObservers).toBe(derivedMaxObservers(4));
        expect(game.playerRoles['0']).toBe('observer');
        expect(game.players[0]?.name).toBe('Teacher');
        expect(game.slotClaims?.['0']).toBe('host-claim');
        expect(game.visibility).toBe('private');
        expect(game.status).toBe('PENDING');
        expect(firstUnclaimedStudent(game)).toBeGreaterThan(0);
    });

    it('lists only public classrooms with open student seats', () => {
        const priv = makeGame({ visibility: 'private' });
        expect(isListedInPublicLobby(priv, 1_000_000)).toBe(false);

        const pub = makeGame({ visibility: 'public' });
        expect(isListedInPublicLobby(pub, 1_000_000)).toBe(true);

        // Fill all student seats
        for (let i = 0; i < pub.maxStudents; i++) {
            const slot = firstUnclaimedStudent(pub);
            assignSlotClaim(pub, slot, `c-${slot}`);
            pub.players[slot] = { slotIndex: slot, name: `S${slot}` };
        }
        expect(hasOpenStudentSeat(pub)).toBe(false);
        expect(isListedInPublicLobby(pub, 1_000_000)).toBe(false);
    });

    it('activates on first student join and allows late joins while ACTIVE', () => {
        const game = makeGame({ visibility: 'public' });
        const slot = firstUnclaimedStudent(game);
        assignSlotClaim(game, slot, 's1');
        game.players[slot] = { slotIndex: slot, name: 'Ada' };
        expect(activateOnFirstStudent(game)).toBe(true);
        expect(game.status).toBe('ACTIVE');
        expect(activateOnFirstStudent(game)).toBe(false);
        expect(canJoinAsStudent(game, 1_000_000)).toBe(true);
    });

    it('resolves invite tokens to roles', () => {
        const game = makeGame();
        expect(resolveInviteToken(game, 'student-token')).toBe('student');
        expect(resolveInviteToken(game, 'observer-token')).toBe('observer');
        expect(resolveInviteToken(game, 'nope')).toBeNull();
    });

    it('allows observer join until seats are full', () => {
        const now = 1_000_000;
        const game = makeGame({ maxStudents: 2, now });
        // host already claimed slot 0; 2 more observer seats for maxObservers=3
        expect(canJoinAsObserver(game, now)).toBe(true);
        const next = findFirstUnclaimedObserverSlot(game);
        expect(next).toBe(1);
        assignSlotClaim(game, 1, 'o1');
        assignSlotClaim(game, 2, 'o2');
        expect(canJoinAsObserver(game, now)).toBe(false);
    });

    it('expires into COMPLETED with grace then past-grace', () => {
        const game = makeGame({ now: 1_000_000, expirationDays: 1 });
        const beforeExpiry = game.expiresAt - 1;
        expect(applyExpiration(game, beforeExpiry)).toBe(false);
        expect(game.status).toBe('PENDING');

        const atExpiry = game.expiresAt;
        expect(applyExpiration(game, atExpiry)).toBe(true);
        expect(game.status).toBe('COMPLETED');
        expect(game.graceEndsAt).toBe(game.expiresAt + GRACE_PERIOD_MS);
        expect(canJoinAsStudent(game, atExpiry)).toBe(false);
        expect(isPastGrace(game, atExpiry + GRACE_PERIOD_MS - 1)).toBe(false);
        expect(isPastGrace(game, atExpiry + GRACE_PERIOD_MS)).toBe(true);
    });

    it('backfills graceEndsAt from expiresAt for COMPLETED records', () => {
        const game = makeGame({ now: 1_000_000, expirationDays: 1 });
        game.status = 'COMPLETED';
        delete game.graceEndsAt;
        const lateNow = game.expiresAt + 60_000;
        expect(applyExpiration(game, lateNow)).toBe(true);
        expect(game.graceEndsAt).toBe(game.expiresAt + GRACE_PERIOD_MS);
        expect(applyExpiration(game, lateNow)).toBe(false);
    });

    it('treats claimedSlots as claimed when slotClaims are stripped', () => {
        const game = makeGame();
        const slot = firstUnclaimedStudent(game);
        expect(isSlotClaimed(game, slot)).toBe(false);
        game.slotClaims = undefined;
        game.claimedSlots = [String(slot)];
        expect(isSlotClaimed(game, slot)).toBe(true);
    });

    it('clamps students and expiration days', () => {
        expect(clampMaxStudents(0)).toBe(MIN_STUDENTS);
        expect(clampMaxStudents(99)).toBe(MAX_STUDENTS);
        expect(clampExpirationDays(0)).toBe(1);
        expect(clampExpirationDays(200)).toBe(90);
    });

    it('stripInviteSecretsForStudent clears tokens and claim UUIDs', () => {
        const game = makeGame();
        const slot = firstUnclaimedStudent(game);
        assignSlotClaim(game, slot, 'student-claim');
        const stripped = stripInviteSecretsForStudent(game);
        expect(stripped.studentInviteToken).toBe('');
        expect(stripped.observerInviteToken).toBe('');
        expect(stripped.slotClaims).toBeUndefined();
        expect(stripped.claimedSlots).toEqual(expect.arrayContaining(['0', String(slot)]));
    });
});
