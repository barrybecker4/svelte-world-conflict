export type PlayerRole = 'student' | 'observer';
export type TeacherStyle = 'encouraging' | 'neutral' | 'socratic' | 'gameshow';
export type MasteryLevel = 'recall' | 'comprehension' | 'application' | 'analysis';
export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export interface Player {
    slotIndex: number;
    name: string;
}

export interface SubSkill {
    id: string;
    name: string;
    description: string;
    order: number;
}

/** How a student message was submitted — answers are graded; questions are clarifications. */
export type StudentMessageKind = 'answer' | 'question';

export interface TeachingMessage {
    id: string;
    role: 'teacher' | 'student';
    content: string;
    /** true = visible to all students and observers; false = private to this student + observers */
    broadcast: boolean;
    /** null for broadcasts; slotIndex for individual messages */
    targetSlot: number | null;
    /** Present on student messages: answer attempt vs clarification question. */
    studentKind?: StudentMessageKind;
    subSkillId?: string;
    imageUrl?: string;
    timestamp: number;
}

export interface StudentState {
    subSkillMastery: Record<string, number>;
    overallMastery: number;
    currentSubSkillId: string | null;
    masteryLevel: MasteryLevel;
    consecutiveMisses: number;
    masteredAt?: number;
    chatHistory: TeachingMessage[];
}

export interface MasteryQuestGameState {
    topic: string;
    subSkills: SubSkill[];
    teacherStyle: TeacherStyle;
    masteryThreshold: number;
    showPeerProgress: boolean;
    imageGenerationEnabled: boolean;
    studentStates: Record<string, StudentState>;
    broadcastMessages: TeachingMessage[];
    pendingImagesBySlot: Record<string, { url: string; messageId: string }>;
    winnersInOrder: number[];
}

export interface MasteryQuestGameRecord {
    gameId: string;
    status: GameStatus;
    hostUserId?: string;
    maxStudents: number;
    maxObservers: number;
    players: Player[];
    playerRoles: Record<string, PlayerRole>;
    mq: MasteryQuestGameState;
    slotClaims?: Record<string, string>;
    /** Slot indices that have been claimed — safe to send to clients (no UUIDs). */
    claimedSlots?: string[];
    connectedSlots?: Record<string, true>;
    createdAt: number;
    lastUpdateAt?: number;
}

export interface StudentStanding {
    slotIndex: number;
    name: string;
    overallMastery: number;
    masteredAt?: number;
    rank: number;
}
