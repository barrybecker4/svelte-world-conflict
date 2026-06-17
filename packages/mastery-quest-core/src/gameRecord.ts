import type {
    MasteryQuestGameRecord,
    MasteryQuestGameState,
    Player,
    PlayerRole,
    SubSkill,
    TeacherStyle
} from './types';
import { createInitialStudentState } from './mastery';

export interface CreateGameOptions {
    gameId: string;
    hostUserId: string;
    topic: string;
    subSkills: SubSkill[];
    teacherStyle: TeacherStyle;
    masteryThreshold: number;
    showPeerProgress: boolean;
    imageGenerationEnabled: boolean;
    players: Array<{ name: string; role: PlayerRole }>;
    maxStudents: number;
    maxObservers: number;
    now?: number;
}

export function createNewGameRecord(opts: CreateGameOptions): MasteryQuestGameRecord {
    const now = opts.now ?? Date.now();

    const players: Player[] = opts.players.map((p, i) => ({
        slotIndex: i,
        name: p.name
    }));

    const playerRoles: Record<string, PlayerRole> = {};
    const studentStates: Record<string, PlayerRole> = {};
    for (let i = 0; i < opts.players.length; i++) {
        const role = opts.players[i]!.role;
        playerRoles[String(i)] = role;
        if (role === 'student') {
            studentStates[String(i)] = role;
        }
    }

    const mq: MasteryQuestGameState = {
        topic: opts.topic,
        subSkills: opts.subSkills,
        teacherStyle: opts.teacherStyle,
        masteryThreshold: opts.masteryThreshold,
        showPeerProgress: opts.showPeerProgress,
        imageGenerationEnabled: opts.imageGenerationEnabled,
        studentStates: Object.fromEntries(
            Object.keys(studentStates).map((slot) => [
                slot,
                createInitialStudentState(opts.subSkills)
            ])
        ),
        broadcastMessages: [],
        pendingImagesBySlot: {},
        winnersInOrder: []
    };

    const totalPlayers = players.length;
    const status = totalPlayers >= 1 && Object.values(playerRoles).some((r) => r === 'student')
        ? 'PENDING'
        : 'PENDING';

    return {
        gameId: opts.gameId,
        status,
        hostUserId: opts.hostUserId,
        maxStudents: opts.maxStudents,
        maxObservers: opts.maxObservers,
        players,
        playerRoles,
        mq,
        slotClaims: {},
        connectedSlots: {},
        createdAt: now,
        lastUpdateAt: now
    };
}

export function assignSlotClaim(
    game: MasteryQuestGameRecord,
    slot: number,
    claimId: string
): void {
    if (!game.slotClaims) game.slotClaims = {};
    game.slotClaims[String(slot)] = claimId;
}

export function getSlotClaim(game: MasteryQuestGameRecord, slot: number): string | undefined {
    return game.slotClaims?.[String(slot)];
}

export function setSlotConnected(
    game: MasteryQuestGameRecord,
    slot: number,
    connected: boolean
): void {
    if (!game.connectedSlots) game.connectedSlots = {};
    if (connected) {
        game.connectedSlots[String(slot)] = true;
    } else {
        delete game.connectedSlots[String(slot)];
    }
}

export function isLobbyReadyToStart(game: MasteryQuestGameRecord): boolean {
    const studentSlots = Object.entries(game.playerRoles)
        .filter(([, role]) => role === 'student')
        .map(([slot]) => slot);
    return studentSlots.length > 0 && studentSlots.every((slot) => !!game.slotClaims?.[slot]);
}

export function activateGame(game: MasteryQuestGameRecord): void {
    game.status = 'ACTIVE';
}
