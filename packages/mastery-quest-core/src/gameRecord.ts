import type {
    ClassroomVisibility,
    MasteryQuestGameRecord,
    MasteryQuestGameState,
    Player,
    PlayerRole,
    SubSkill,
    TeacherStyle
} from './types';
import { createInitialStudentState, getObserverSlotIndices, getStudentSlotIndices } from './mastery';

export const MIN_STUDENTS = 1;
export const MAX_STUDENTS = 12;
export const MIN_EXPIRATION_DAYS = 1;
export const MAX_EXPIRATION_DAYS = 90;
export const DEFAULT_EXPIRATION_DAYS = 7;
export const GRACE_PERIOD_MS = 7 * 24 * 60 * 60 * 1000;

export function derivedMaxObservers(maxStudents: number): number {
    return maxStudents + 1;
}

export function clampMaxStudents(n: number): number {
    return Math.max(MIN_STUDENTS, Math.min(MAX_STUDENTS, Math.floor(n)));
}

export function clampExpirationDays(days: number): number {
    return Math.max(MIN_EXPIRATION_DAYS, Math.min(MAX_EXPIRATION_DAYS, Math.floor(days)));
}

export interface CreateGameOptions {
    gameId: string;
    hostUserId: string;
    hostName: string;
    hostClaimId: string;
    topic: string;
    subSkills: SubSkill[];
    teacherStyle: TeacherStyle;
    masteryThreshold: number;
    showPeerProgress: boolean;
    imageGenerationEnabled: boolean;
    maxStudents: number;
    visibility?: ClassroomVisibility;
    expirationDays?: number;
    studentInviteToken: string;
    observerInviteToken: string;
    now?: number;
}

/** Build empty student + observer seats; host claims observer slot 0. */
export function buildClassroomSeats(
    maxStudents: number,
    maxObservers: number,
    hostName: string
): Array<{ name: string; role: PlayerRole }> {
    const seats: Array<{ name: string; role: PlayerRole }> = [];
    for (let i = 0; i < maxObservers; i++) {
        seats.push({ name: i === 0 ? hostName : '', role: 'observer' });
    }
    for (let i = 0; i < maxStudents; i++) {
        seats.push({ name: '', role: 'student' });
    }
    return seats;
}

export function createNewGameRecord(opts: CreateGameOptions): MasteryQuestGameRecord {
    const now = opts.now ?? Date.now();
    const maxStudents = clampMaxStudents(opts.maxStudents);
    const maxObservers = derivedMaxObservers(maxStudents);
    const expirationDays = clampExpirationDays(opts.expirationDays ?? DEFAULT_EXPIRATION_DAYS);
    const seats = buildClassroomSeats(maxStudents, maxObservers, opts.hostName.trim() || 'Host');

    const players: Player[] = seats.map((p, i) => ({
        slotIndex: i,
        name: p.name
    }));

    const playerRoles: Record<string, PlayerRole> = {};
    const studentSlotKeys: string[] = [];
    for (let i = 0; i < seats.length; i++) {
        const role = seats[i]!.role;
        playerRoles[String(i)] = role;
        if (role === 'student') studentSlotKeys.push(String(i));
    }

    const mq: MasteryQuestGameState = {
        topic: opts.topic,
        subSkills: opts.subSkills,
        teacherStyle: opts.teacherStyle,
        masteryThreshold: opts.masteryThreshold,
        showPeerProgress: opts.showPeerProgress,
        imageGenerationEnabled: opts.imageGenerationEnabled,
        studentStates: Object.fromEntries(
            studentSlotKeys.map(slot => [slot, createInitialStudentState(opts.subSkills)])
        ),
        broadcastMessages: [],
        pendingImagesBySlot: {},
        winnersInOrder: [],
        classIntroStarted: false
    };

    const game: MasteryQuestGameRecord = {
        gameId: opts.gameId,
        status: 'PENDING',
        hostUserId: opts.hostUserId,
        visibility: opts.visibility ?? 'private',
        maxStudents,
        maxObservers,
        studentInviteToken: opts.studentInviteToken,
        observerInviteToken: opts.observerInviteToken,
        expiresAt: now + expirationDays * 24 * 60 * 60 * 1000,
        players,
        playerRoles,
        mq,
        slotClaims: { '0': opts.hostClaimId },
        connectedSlots: {},
        createdAt: now,
        lastUpdateAt: now
    };

    return game;
}

export function assignSlotClaim(game: MasteryQuestGameRecord, slot: number, claimId: string): void {
    if (!game.slotClaims) game.slotClaims = {};
    game.slotClaims[String(slot)] = claimId;
}

export function getSlotClaim(game: MasteryQuestGameRecord, slot: number): string | undefined {
    return game.slotClaims?.[String(slot)];
}

export function setSlotConnected(game: MasteryQuestGameRecord, slot: number, connected: boolean): void {
    if (!game.connectedSlots) game.connectedSlots = {};
    if (connected) {
        game.connectedSlots[String(slot)] = true;
    } else {
        delete game.connectedSlots[String(slot)];
    }
}

export function claimedSlotKeys(game: MasteryQuestGameRecord): string[] {
    return Object.keys(game.slotClaims ?? {});
}

export function isSlotClaimed(game: MasteryQuestGameRecord, slot: number): boolean {
    const key = String(slot);
    if (game.slotClaims?.[key]) return true;
    return (game.claimedSlots ?? []).includes(key);
}

export function countClaimedStudents(game: MasteryQuestGameRecord): number {
    return getStudentSlotIndices(game).filter(slot => isSlotClaimed(game, slot)).length;
}

export function countClaimedObservers(game: MasteryQuestGameRecord): number {
    return getObserverSlotIndices(game).filter(slot => isSlotClaimed(game, slot)).length;
}

export function hasOpenStudentSeat(game: MasteryQuestGameRecord): boolean {
    return getStudentSlotIndices(game).some(slot => !isSlotClaimed(game, slot));
}

export function hasOpenObserverSeat(game: MasteryQuestGameRecord): boolean {
    return getObserverSlotIndices(game).some(slot => !isSlotClaimed(game, slot));
}

export function findFirstUnclaimedObserverSlot(game: MasteryQuestGameRecord): number {
    return getObserverSlotIndices(game).find(slot => !isSlotClaimed(game, slot)) ?? -1;
}

export function isExpired(game: MasteryQuestGameRecord, now = Date.now()): boolean {
    return now >= game.expiresAt;
}

export function isPastGrace(game: MasteryQuestGameRecord, now = Date.now()): boolean {
    const graceEnds = game.graceEndsAt ?? game.expiresAt + GRACE_PERIOD_MS;
    return now >= graceEnds;
}

/** Apply expiry → COMPLETED + graceEndsAt. Returns true if status changed. */
export function applyExpiration(game: MasteryQuestGameRecord, now = Date.now()): boolean {
    if (game.status === 'COMPLETED') {
        if (!game.graceEndsAt) {
            game.graceEndsAt = game.expiresAt + GRACE_PERIOD_MS;
            return true;
        }
        return false;
    }
    if (!isExpired(game, now)) return false;
    game.status = 'COMPLETED';
    game.graceEndsAt = now + GRACE_PERIOD_MS;
    game.lastUpdateAt = now;
    return true;
}

export function isJoinableStatus(game: MasteryQuestGameRecord): boolean {
    return game.status === 'PENDING' || game.status === 'ACTIVE';
}

export function canJoinAsStudent(game: MasteryQuestGameRecord, now = Date.now()): boolean {
    if (isExpired(game, now) || game.status === 'COMPLETED') return false;
    if (!isJoinableStatus(game)) return false;
    return hasOpenStudentSeat(game);
}

export function canJoinAsObserver(game: MasteryQuestGameRecord, now = Date.now()): boolean {
    if (isExpired(game, now) || game.status === 'COMPLETED') return false;
    if (!isJoinableStatus(game)) return false;
    return hasOpenObserverSeat(game);
}

/** Public lobby listing: public, not completed, open student seats, not expired. */
export function isListedInPublicLobby(game: MasteryQuestGameRecord, now = Date.now()): boolean {
    if (game.visibility !== 'public') return false;
    if (isExpired(game, now) || game.status === 'COMPLETED') return false;
    return hasOpenStudentSeat(game);
}

/** Activate when the first student joins. Returns true if newly activated. */
export function activateOnFirstStudent(game: MasteryQuestGameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    const hasStudent = getStudentSlotIndices(game).some(slot => !!game.slotClaims?.[String(slot)]);
    if (!hasStudent) return false;
    game.status = 'ACTIVE';
    return true;
}

export function activateGame(game: MasteryQuestGameRecord): void {
    game.status = 'ACTIVE';
}

/** @deprecated Use activateOnFirstStudent — kept for transitional imports. */
export function isLobbyReadyToStart(game: MasteryQuestGameRecord): boolean {
    return getStudentSlotIndices(game).some(slot => !!game.slotClaims?.[String(slot)]);
}

export function resolveInviteToken(
    game: MasteryQuestGameRecord,
    token: string
): PlayerRole | null {
    if (token === game.studentInviteToken) return 'student';
    if (token === game.observerInviteToken) return 'observer';
    return null;
}

/** Strip secrets unsafe for student clients. */
export function stripInviteSecretsForStudent(game: MasteryQuestGameRecord): MasteryQuestGameRecord {
    return {
        ...game,
        studentInviteToken: '',
        observerInviteToken: '',
        slotClaims: undefined,
        claimedSlots: claimedSlotKeys(game)
    };
}

/** Observers may see student invite for sharing UI when they are the host; strip claim UUIDs. */
export function stripSecretsForObserver(game: MasteryQuestGameRecord): MasteryQuestGameRecord {
    return {
        ...game,
        slotClaims: undefined,
        claimedSlots: claimedSlotKeys(game)
    };
}
