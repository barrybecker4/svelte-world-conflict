import type {
    ClassroomVisibility,
    MasteryQuestGameRecord,
    MasteryQuestGameState,
    Player,
    PlayerRole,
    SubSkill,
    TeacherStyle
} from '../types';
import { createInitialStudentState, getStudentSlotIndices } from '../mastery';
import { GRACE_PERIOD_MS } from './constants';
import { hasOpenObserverSeat, hasOpenStudentSeat, isSlotClaimed } from './claims';
import { buildClassroomSeats, clampMaxStudents, derivedMaxObservers, resolveExpirationDays } from './seats';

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

function buildRolesAndStudentKeys(seats: Array<{ name: string; role: PlayerRole }>): {
    players: Player[];
    playerRoles: Record<string, PlayerRole>;
    studentSlotKeys: string[];
} {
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
    return { players, playerRoles, studentSlotKeys };
}

function buildInitialMq(
    opts: CreateGameOptions,
    studentSlotKeys: string[]
): MasteryQuestGameState {
    return {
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
}

export function createNewGameRecord(opts: CreateGameOptions): MasteryQuestGameRecord {
    const now = opts.now ?? Date.now();
    const maxStudents = clampMaxStudents(opts.maxStudents);
    const maxObservers = derivedMaxObservers(maxStudents);
    const expirationDays = resolveExpirationDays(opts.expirationDays);
    const seats = buildClassroomSeats(maxStudents, maxObservers, opts.hostName.trim() || 'Host');
    const { players, playerRoles, studentSlotKeys } = buildRolesAndStudentKeys(seats);

    return {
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
        mq: buildInitialMq(opts, studentSlotKeys),
        slotClaims: { '0': opts.hostClaimId },
        connectedSlots: {},
        createdAt: now,
        lastUpdateAt: now
    };
}

export function isExpired(game: MasteryQuestGameRecord, now = Date.now()): boolean {
    return now >= game.expiresAt;
}

export function isPastGrace(game: MasteryQuestGameRecord, now = Date.now()): boolean {
    const graceEnds = game.graceEndsAt ?? game.expiresAt + GRACE_PERIOD_MS;
    return now >= graceEnds;
}

function graceEndsAtFor(game: MasteryQuestGameRecord): number {
    return game.expiresAt + GRACE_PERIOD_MS;
}

/** Apply expiry → COMPLETED + graceEndsAt. Returns true if status changed or grace backfilled. */
export function applyExpiration(game: MasteryQuestGameRecord, now = Date.now()): boolean {
    if (game.status === 'COMPLETED') {
        if (!game.graceEndsAt) {
            game.graceEndsAt = graceEndsAtFor(game);
            return true;
        }
        return false;
    }
    if (!isExpired(game, now)) return false;
    game.status = 'COMPLETED';
    game.graceEndsAt = graceEndsAtFor(game);
    game.lastUpdateAt = now;
    return true;
}

export function isJoinableStatus(game: MasteryQuestGameRecord): boolean {
    return game.status === 'PENDING' || game.status === 'ACTIVE';
}

function isClosedForJoin(game: MasteryQuestGameRecord, now: number): boolean {
    return isExpired(game, now) || game.status === 'COMPLETED';
}

export function canJoinAsStudent(game: MasteryQuestGameRecord, now = Date.now()): boolean {
    if (isClosedForJoin(game, now) || !isJoinableStatus(game)) return false;
    return hasOpenStudentSeat(game);
}

export function canJoinAsObserver(game: MasteryQuestGameRecord, now = Date.now()): boolean {
    if (isClosedForJoin(game, now) || !isJoinableStatus(game)) return false;
    return hasOpenObserverSeat(game);
}

/** Public lobby listing: public, not completed, open student seats, not expired. */
export function isListedInPublicLobby(game: MasteryQuestGameRecord, now = Date.now()): boolean {
    if (game.visibility !== 'public') return false;
    if (isClosedForJoin(game, now)) return false;
    return hasOpenStudentSeat(game);
}

/** Activate when the first student joins. Returns true if newly activated. */
export function activateOnFirstStudent(game: MasteryQuestGameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    const hasStudent = getStudentSlotIndices(game).some(slot => isSlotClaimed(game, slot));
    if (!hasStudent) return false;
    game.status = 'ACTIVE';
    return true;
}
