import type { RuleNode, StandingRule, ThenEffect, VotingThreshold } from './dsl/types';

export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export type PlayerId = string;

export interface PointsLock {
    type: 'untilProposalPasses';
}

export interface NomicPlayer {
    id: PlayerId;
    slotIndex: number;
    name: string;
    color: string;
    score: number;
    cannotEarnUntil: PointsLock | null;
    /** When true, the server runs easy AI for votes and proposing. */
    isAi?: boolean;
}

export interface TurnState {
    turnOrder: PlayerId[];
    currentIndex: number;
}

export type VoteChoice = 'FOR' | 'AGAINST' | 'ABSTAIN';

export type ProposalKind =
    | { type: 'addRule'; mutable: boolean; title: string; dsl: RuleNode }
    | { type: 'repealRule'; targetRuleId: string }
    | { type: 'amendRule'; targetRuleId: string; title: string; dsl: RuleNode }
    | { type: 'flipMutable'; targetRuleId: string; mutable: boolean }
    | { type: 'executeEffects'; title: string; effects: ThenEffect[] };

export interface ActiveProposal {
    id: string;
    title: string;
    kind: ProposalKind;
    proposedBy: PlayerId;
    votes: Partial<Record<PlayerId, VoteChoice>>;
    openedAt: number;
    deadlineAt: number;
}

export interface QueuedProposal {
    id: string;
    title: string;
    kind: ProposalKind;
    proposedBy: PlayerId;
    /** When this was queued (FIFO). */
    queuedAt: number;
}

export type GameEvent =
    | { type: 'proposalPassed'; proposalId: string }
    | { type: 'proposalFailed'; proposalId: string }
    | { type: 'turnAdvanced' }
    | {
          type: 'pointsChanged';
          playerId: PlayerId;
          delta: number;
          direction: 'earn' | 'lose';
          prevScore: number;
          newScore: number;
      }
    | { type: 'diceRolled'; rollerId: PlayerId; faces: number; value: number };

export interface ActivityEntry {
    at: number;
    message: string;
}

export interface NomicGameState {
    rules: StandingRule[];
    players: NomicPlayer[];
    turn: TurnState;
    votingThreshold: VotingThreshold;
    activeProposal: ActiveProposal | null;
    queue: QueuedProposal[];
    /** Monotonic server clock for deadlines. */
    lastResolvedAt: number;
}

export interface GameRecord {
    gameId: string;
    status: GameStatus;
    hostSlotIndex: number;
    maxPlayers: number;
    createdAt: number;
    lastUpdateAt?: number;
    players: NomicPlayer[];
    nomic: NomicGameState;
    activity: ActivityEntry[];
    rngSeed: number;
    rngCounter: number;
}

export interface OpenGameInfo {
    gameId: string;
    status: string;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    players?: NomicPlayer[];
}

export interface OpenGamesList {
    games: OpenGameInfo[];
    lastUpdated: number;
}

export function playerIdFromSlot(slotIndex: number): PlayerId {
    return `p${slotIndex}`;
}
