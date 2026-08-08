import { describe, expect, it } from 'vitest';
import { assignSlotClaim, createNewGameRecord } from './gameRecord';
import { getStudentSlotIndices } from './mastery';
import type { MasteryQuestGameRecord, SubSkill, TeachingMessage } from './types';
import { filterGameRecordForObserver, filterGameRecordForSlot, visibleChatForSlot } from './visibility';

const subSkills: SubSkill[] = [
    { id: 'a', name: 'A', description: 'Skill A', order: 1 },
    { id: 'b', name: 'B', description: 'Skill B', order: 2 }
];

function makeGame(overrides: Partial<Parameters<typeof createNewGameRecord>[0]> = {}): MasteryQuestGameRecord {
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
        maxStudents: 2,
        visibility: 'private',
        expirationDays: 7,
        studentInviteToken: 'student-token',
        observerInviteToken: 'observer-token',
        now: 1_000_000,
        ...overrides
    });
}

function claimStudents(game: MasteryQuestGameRecord): { slotA: number; slotB: number } {
    const [slotA, slotB] = getStudentSlotIndices(game);
    assignSlotClaim(game, slotA!, 'claim-a');
    assignSlotClaim(game, slotB!, 'claim-b');
    game.players[slotA!] = { slotIndex: slotA!, name: 'Ada' };
    game.players[slotB!] = { slotIndex: slotB!, name: 'Bea' };
    return { slotA: slotA!, slotB: slotB! };
}

function msg(partial: Partial<TeachingMessage> & Pick<TeachingMessage, 'id' | 'content'>): TeachingMessage {
    return {
        role: 'teacher',
        broadcast: false,
        targetSlot: null,
        timestamp: 0,
        ...partial
    };
}

describe('visibleChatForSlot', () => {
    it('merges broadcasts with private chat, dedupes by id, sorts by time', () => {
        const game = makeGame();
        const { slotA } = claimStudents(game);
        game.mq.broadcastMessages = [
            msg({ id: 'b1', content: 'intro', broadcast: true, timestamp: 20 }),
            msg({ id: 'dup', content: 'shared', broadcast: true, timestamp: 5 })
        ];
        game.mq.studentStates[String(slotA)]!.chatHistory = [
            msg({ id: 'dup', content: 'shared-copy', broadcast: true, timestamp: 5 }),
            msg({ id: 'p1', content: 'private', targetSlot: slotA, timestamp: 10 })
        ];

        const visible = visibleChatForSlot(game, slotA);
        expect(visible.map(m => m.id)).toEqual(['dup', 'p1', 'b1']);
        expect(visible.find(m => m.id === 'dup')?.content).toBe('shared');
    });
});

describe('filterGameRecordForSlot', () => {
    it('strips invite tokens and claim UUIDs; exposes claimedSlots', () => {
        const game = makeGame();
        const { slotA } = claimStudents(game);
        const filtered = filterGameRecordForSlot(game, slotA);

        expect(filtered.studentInviteToken).toBe('');
        expect(filtered.observerInviteToken).toBe('');
        expect(filtered.slotClaims).toBeUndefined();
        expect(filtered.claimedSlots).toEqual(expect.arrayContaining(['0', String(slotA)]));
    });

    it('keeps own chat private messages and peer chat empty', () => {
        const game = makeGame();
        const { slotA, slotB } = claimStudents(game);
        game.mq.broadcastMessages = [msg({ id: 'b1', content: 'hi', broadcast: true, timestamp: 1 })];
        game.mq.studentStates[String(slotA)]!.chatHistory = [
            msg({ id: 'a1', content: 'mine', targetSlot: slotA, timestamp: 2 })
        ];
        game.mq.studentStates[String(slotB)]!.chatHistory = [
            msg({ id: 'bpriv', content: 'secret', targetSlot: slotB, timestamp: 3 })
        ];

        const filtered = filterGameRecordForSlot(game, slotA);
        expect(filtered.mq.studentStates[String(slotA)]!.chatHistory.map(m => m.id)).toEqual(['a1']);
        expect(filtered.mq.studentStates[String(slotB)]!.chatHistory).toEqual([]);
        expect(filtered.mq.broadcastMessages.map(m => m.id)).toEqual(['b1']);
    });

    it('redacts peer progress fields when showPeerProgress is false', () => {
        const game = makeGame({ showPeerProgress: false });
        const { slotA, slotB } = claimStudents(game);
        const peer = game.mq.studentStates[String(slotB)]!;
        peer.subSkillMastery = { a: 90, b: 40 };
        peer.overallMastery = 65;
        peer.currentSubSkillId = 'b';
        peer.masteryLevel = 'application';
        peer.consecutiveMisses = 4;
        peer.masteredAt = 123;
        peer.openingStarted = true;

        const filtered = filterGameRecordForSlot(game, slotA);
        const redacted = filtered.mq.studentStates[String(slotB)]!;
        expect(redacted.subSkillMastery).toEqual({});
        expect(redacted.overallMastery).toBe(0);
        expect(redacted.currentSubSkillId).toBeNull();
        expect(redacted.masteryLevel).toBe('recall');
        expect(redacted.consecutiveMisses).toBe(0);
        expect(redacted.masteredAt).toBeUndefined();
        expect(redacted.openingStarted).toBeUndefined();
        expect(redacted.chatHistory).toEqual([]);
    });

    it('keeps peer mastery when showPeerProgress is true but clears peer chat', () => {
        const game = makeGame({ showPeerProgress: true });
        const { slotA, slotB } = claimStudents(game);
        const peer = game.mq.studentStates[String(slotB)]!;
        peer.subSkillMastery = { a: 90 };
        peer.overallMastery = 90;
        peer.chatHistory = [msg({ id: 'x', content: 'hidden', targetSlot: slotB, timestamp: 1 })];

        const filtered = filterGameRecordForSlot(game, slotA);
        const visiblePeer = filtered.mq.studentStates[String(slotB)]!;
        expect(visiblePeer.subSkillMastery).toEqual({ a: 90 });
        expect(visiblePeer.overallMastery).toBe(90);
        expect(visiblePeer.chatHistory).toEqual([]);
    });

    it('restricts pendingImagesBySlot to the viewing student', () => {
        const game = makeGame();
        const { slotA, slotB } = claimStudents(game);
        game.mq.pendingImagesBySlot = {
            [String(slotA)]: { url: 'https://a', messageId: 'm-a' },
            [String(slotB)]: { url: 'https://b', messageId: 'm-b' }
        };

        const filtered = filterGameRecordForSlot(game, slotA);
        expect(filtered.mq.pendingImagesBySlot).toEqual({
            [String(slotA)]: { url: 'https://a', messageId: 'm-a' }
        });
    });
});

describe('filterGameRecordForObserver', () => {
    it('keeps invite tokens and drops claim UUIDs', () => {
        const game = makeGame();
        claimStudents(game);
        const filtered = filterGameRecordForObserver(game);
        expect(filtered.studentInviteToken).toBe('student-token');
        expect(filtered.observerInviteToken).toBe('observer-token');
        expect(filtered.slotClaims).toBeUndefined();
        expect(filtered.claimedSlots?.length).toBeGreaterThan(0);
    });
});
