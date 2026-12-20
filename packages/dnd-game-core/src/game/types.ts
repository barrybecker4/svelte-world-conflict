import type { SceneImageSize } from '../sceneImage/config';
import type { NarrativeVerbosity } from './narrativeVerbosity';

export type GameDifficulty = 'easy' | 'medium' | 'hard';
export type { NarrativeVerbosity } from './narrativeVerbosity';
import type { CharacterSheet, PlayerSetup } from '../character/types';
import type { ChatMessage, ChatKind } from '../chat/types';
import type { EventLog } from '../event/types';
import type { PartyLayout } from '../party/types';
import type { CompanionRoster } from '../companion/types';
import type { ForceRoster } from '../force/types';
import type { CampaignLevelsState } from '../level/types';
import type { ExplorationMap, PendingImage, VisualEntity } from '../map/types';
import type { ScenarioObjectiveProgress } from '../scenario/types';
import type { OocIntent } from '../chat/oocIntent';
import type { MovementIntent } from '../turn/plan/playerBeatPlan';
import type { RollTheaterState } from '../dice/theaterRolls';
import type { PendingLevelUp } from '../sheet/progression/levelUpTypes';

export type { PendingLevelUp, LevelUpStep } from '../sheet/progression/levelUpTypes';
export type { SceneImageSize };
export type { RollTheaterState, TheaterRollBatch, TheaterRollEntry, TheaterRollFlair } from '../dice/theaterRolls';

export type GameStatus = 'PENDING' | 'ACTIVE' | 'PAUSED' | 'COMPLETED';

export interface DndGameState {
    scenarioId: string;
    /** easy = legacy soft play; medium/hard enforce real HP loss and death. */
    difficulty?: GameDifficulty;
    objectiveProgress?: ScenarioObjectiveProgress;
    sheets: Record<string, CharacterSheet>;
    /** Named traveling NPCs (not PC seats). */
    companions?: CompanionRoster;
    /** GM-only full sheets for companions; never sent to clients. */
    companionSheets?: Record<string, CharacterSheet>;
    /** Aggregate forces (armies / militias); no per-soldier sheets. */
    forces?: ForceRoster;
    log: EventLog;
    chatTail: ChatMessage[];
    party?: PartyLayout;
    /** Pre-generated level blueprints and reveal state (blueprint mode) */
    campaignLevels?: CampaignLevelsState;
    explorationMap?: ExplorationMap;
    /** Latest scene image per narrative thread (split-party groups). */
    pendingImagesByThread?: Record<string, PendingImage>;
    /** @deprecated Use pendingImagesByThread; kept for older saves. */
    pendingImage?: PendingImage;
    visualRegistry?: Record<string, VisualEntity>;
    pauseVotes?: Record<string, true>;
    /** Flux 2 + portrait/scene references for consistent character art. */
    consistentSceneImages?: boolean;
    /** Output size for scene generation (Klein path). Default small. */
    sceneImageSize?: SceneImageSize;
    /** Idempotent keys for server-awarded XP (monster:, trap:, subquest:, etc.) */
    xpAwardedKeys?: string[];
    /** Last established visual look per canonical room id (server-written on scene image success). */
    locationSceneNotes?: Record<string, string>;
    /** Workers AI narrative model id chosen at game creation (overrides worker default). */
    narrativeModel?: string;
    /** DM narration length: terse (default) | normal | expressive. */
    narrativeVerbosity?: NarrativeVerbosity;
    /** Server-resolved roll batches for Dice Theater (capped history). */
    rollTheater?: RollTheaterState;
    /** Per-sheet level-up ceremonies awaiting player choices (key = sheetId / slot string). */
    pendingLevelUps?: Record<string, PendingLevelUp>;
    /** Dev/test: start new PCs one XP below their next level threshold. */
    nearLevelUpStart?: boolean;
}

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI?: boolean;
}

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: GameStatus;
    /** Account id of the host who created the game (for paywall / LLM entitlement) */
    hostUserId?: string;
    /** Set at game creation after Pages host auth; session worker trusts this when AUTH_KV is not shared. */
    hostEntitled?: boolean;
    hostSlotIndex: number;
    maxPlayers: number;
    players: Player[];
    dnd: DndGameState;
    /** Slot index (string key) → character choices while the game is in the lobby */
    playerSetups?: Record<string, PlayerSetup>;
    /** Slot index (string key) → browser claim id for reconnecting players */
    slotClaims?: Record<string, string>;
    /** Slot index (string key) → actively at the game table right now */
    connectedSlots?: Record<string, true>;
    /** Slot index (string key) → last presence heartbeat (ms); used to expire stale connections */
    connectedAt?: Record<string, number>;
    createdAt: number;
    lastUpdateAt?: number;
    rematchGameId?: string;
    rematchArrivedSlots?: number[];
}

export interface OpenGameInfo {
    gameId: string;
    status: string;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    scenarioTitle?: string;
    difficulty?: GameDifficulty;
    players?: Player[];
}

export interface OpenGamesList {
    games: OpenGameInfo[];
}

export type DndOutgoingMessage =
    | { type: 'subscribe'; gameId: string; playerId?: string; gameSnapshot?: GameRecord }
    | { type: 'unsubscribe'; gameId: string }
    | { type: 'ping' }
    | {
          type: 'chat';
          gameId: string;
          playerId: string;
          kind: ChatKind;
          text: string;
          movementIntent?: MovementIntent;
          oocIntent?: OocIntent;
      }
    | { type: 'pauseRequest'; gameId: string; playerId: string }
    | { type: 'pauseAck'; gameId: string; playerId: string }
    | {
          type: 'levelUpCommit';
          gameId: string;
          playerId: string;
          step: 'hp' | 'asi' | 'spell';
          choices: Record<string, unknown>;
      }
    | { type: 'levelUpPreviewRoll'; gameId: string; playerId: string };
