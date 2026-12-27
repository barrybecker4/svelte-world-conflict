export type Reply = 'YES' | 'NO' | 'DEPENDS';

export type ContentRating = 'everyone' | 'teen' | 'mature' | 'risque';

export type GameDuration = 'short' | 'normal' | 'long';

export type EthicsPhase =
    | 'ASK'
    | 'ANSWER'
    | 'REVEAL'
    | 'CHALLENGE_WINDOW'
    | 'CHALLENGE_PLEA'
    | 'DEFENSE'
    | 'REBUTTAL'
    | 'VOTE'
    | 'JUDGE'
    | 'GIVE_CARD'
    | 'GAME_OVER';

export type VerdictVote = 'SINCERE' | 'BLUFF';

export interface DilemmaJudgeFields {
    virtuousAnswer: 'YES' | 'NO' | 'DEPENDS' | 'MIXED';
    temptation: 'low' | 'medium' | 'high';
    dependsFriendly: boolean;
    expected: { YES: number; NO: number; DEPENDS: number };
}

export interface Dilemma {
    id: string;
    prompt: string;
    tags: string[];
    rating: ContentRating;
    /** Rule-based AI judge priors; required for catalog cards. */
    judge: DilemmaJudgeFields;
}

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI?: boolean;
    userId?: string | null;
}

export interface TurnLogEntry {
    turnIndex: number;
    askingSlot: number;
    answeringSlot: number;
    dilemmaId: string;
    prompt: string;
    embellishment?: string;
    answer: Reply;
    dependsReason?: string;
    replyWas: Reply;
    matched: boolean;
    challenge?: {
        challengerSlot: number;
        challengeReason: string;
        defense?: string;
        rebuttal?: string;
        sincereVotes: number;
        bluffVotes: number;
        outcome: 'SINCERE' | 'BLUFF' | 'TIE' | 'FORFEIT_CHALLENGER' | 'FORFEIT_ANSWERER';
        cardGivenFrom?: number;
        cardGivenTo?: number;
        dilemmaIdGiven?: string;
        judgeReason?: string;
    };
}

export interface ActiveTurn {
    askingSlot: number;
    answeringSlot: number | null;
    dilemmaId: string | null;
    promptText: string | null;
    embellishment: string | null;
    answer: Reply | null;
    dependsReason: string | null;
    replyWas: Reply | null;
    matched: boolean | null;
    challengerSlot: number | null;
    askerPassedChallenge: boolean;
    challengePassedSlots: number[];
    challengeReason: string | null;
    defense: string | null;
    rebuttal: string | null;
    votes: Record<string, VerdictVote>;
    voteReveal: boolean;
    giveFromSlot: number | null;
    giveToSlot: number | null;
}

export interface EthicsGameState {
    phase: EthicsPhase;
    phaseStartedAt: number;
    phaseEndsAt: number;
    turnIndex: number;
    askingSlot: number;
    hands: Record<string, string[]>;
    replies: Record<string, Reply>;
    dilemmaDeck: string[];
    dilemmaDiscard: string[];
    replyDeck: Reply[];
    replyDiscard: Reply[];
    active: ActiveTurn | null;
    turnLog: TurnLogEntry[];
    winnerSlot: number | null;
    /** Selected content ratings. Empty or missing falls back to `ratingCap`. */
    ratingFilter: ContentRating[];
    /** Legacy inclusive cap kept so older saved games still deal. */
    ratingCap?: ContentRating;
    tagFilter: string[];
    /** When false, player-decision phases wait until someone acts. Reveal/judge still auto-advance. */
    timersEnabled: boolean;
    /** Player-decision time limit when timers are enabled. */
    timeLimitMs: number;
    /** Short / Normal / Long — controls deal hand size with player count. Missing ⇒ Normal. */
    gameDuration?: GameDuration;
    oneCardAnnounced: number[];
    /** Two-human games: AI judge rules Challenges instead of a table vote. */
    judgeMode: boolean;
    judgeVerdict: VerdictVote | null;
    judgeReason: string | null;
    /** True when the match ended because too few humans remained after a leave. */
    endedByLeave?: boolean;
}

export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    hostSlotIndex: number;
    status: GameStatus;
    players: Player[];
    maxPlayers: number;
    ethicsState: EthicsGameState;
    createdAt: number;
    lastMoveAt: number;
    lastUpdateAt: number;
    rematchGameId?: string;
    rematchArrivedSlots?: number[];
}

export interface OpenGameInfo {
    hostSlotIndex?: number;
    gameId: string;
    roomCode?: string;
    status: string;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    players?: Player[];
    ratingCap?: ContentRating;
    ratingFilter?: ContentRating[];
}

export interface OpenGamesList {
    games: OpenGameInfo[];
    lastUpdated: number;
}

export type EthicsAction =
    | {
          type: 'ASK';
          dilemmaId: string;
          answeringSlot: number;
          embellishment?: string;
          promptText?: string;
          actorSlot: number;
      }
    | { type: 'ANSWER'; answer: Reply; dependsReason?: string; actorSlot: number }
    | { type: 'PASS_CHALLENGE'; actorSlot: number }
    | { type: 'CONTINUE'; actorSlot: number }
    | { type: 'CHALLENGE'; reason: string; actorSlot: number }
    | { type: 'DEFENSE'; text: string; actorSlot: number }
    | { type: 'REBUTTAL'; text: string; actorSlot: number }
    | { type: 'VOTE'; vote: VerdictVote; actorSlot: number }
    | { type: 'GIVE_CARD'; dilemmaId: string; actorSlot: number }
    | { type: 'HOST_ADVANCE'; actorSlot: number }
    | { type: 'LEAVE'; actorSlot: number }
    | { type: 'TIMEOUT' };
