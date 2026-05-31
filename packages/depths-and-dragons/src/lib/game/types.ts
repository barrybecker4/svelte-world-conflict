import type { CharacterClass, CharacterGender, CharacterRace } from './character/characterOptions';
import type { MovementIntent } from './turn/playerBeatPlan';

export type GameStatus = 'PENDING' | 'ACTIVE' | 'PAUSED' | 'COMPLETED';

export interface PlayerSetup {
    characterName: string;
    race: CharacterRace;
    charClass: CharacterClass;
    gender: CharacterGender;
}

export type EventKind = 'combat' | 'discovery' | 'social' | 'travel' | 'loot';

export interface Abilities {
    STR: number;
    DEX: number;
    CON: number;
    INT: number;
    WIS: number;
    CHA: number;
}

export interface Item {
    id: string;
    name: string;
    quantity?: number;
    description?: string;
}

export interface Spell {
    id: string;
    name: string;
    level: number;
    prepared?: boolean;
}

export interface SpellSlots {
    byLevel: Record<string, { max: number; used: number }>;
}

export interface CharacterSheet {
    id: string;
    ownerSlot: number;
    name: string;
    class: string;
    race: string;
    gender: string;
    /** Female 1e bonus: DEX or CON received the random +1 (−1 STR applied separately). */
    genderBonusStat?: 'DEX' | 'CON';
    level: number;
    hp: { current: number; max: number };
    ac: number;
    abilities: Abilities;
    savingThrows: string[];
    skills: string[];
    inventory: Item[];
    spells: Spell[];
    spellSlots: SpellSlots;
    languages: string[];
    features: string[];
    conditions: string[];
    xp: number;
    gold: number;
    silver?: number;
    notes: string;
}

export interface GameEvent {
    t: number;
    kind: EventKind;
    text: string;
    actors: string[];
    /** Party chat thread when the event occurred (defaults to main for legacy saves). */
    threadId?: string;
}

export interface EventLog {
    compressedSummary: string;
    /** Per-thread compressed history while the party is split. */
    threadSummaries?: Record<string, string>;
    recentEvents: GameEvent[];
}

export type ChatAuthor = number | 'DM';

export type ChatKind = 'speech' | 'action' | 'ooc' | 'system';

export interface ChatMessage {
    id: string;
    t: number;
    authorSlot: ChatAuthor;
    kind: ChatKind;
    text: string;
    /** Chat/DM thread when the message was sent (party group visibility). */
    threadId?: string;
    /** Structured map travel from the exploration UI (merged into beat plan when LLM omits movement). */
    movementIntent?: MovementIntent;
    /** Narrative LLM id for DM system messages (shown in the log). */
    model?: string;
    streaming?: boolean;
    /** Split-party routing only — drives a DM turn, never shown in the chat log. */
    internal?: boolean;
}

export interface PartyGroup {
    id: string;
    memberSlots: number[];
    threadId: string;
    visibleThreadIds: string[];
}

export interface PartyLayout {
    groups: PartyGroup[];
}

export type MapRegionAppearance = 'dungeon' | 'circle' | 'cavern' | 'outdoor';

export interface ScenarioStartingLocation {
    id: string;
    label: string;
    x?: number;
    y?: number;
    appearance?: MapRegionAppearance;
}

export interface ScenarioObjective {
    id: string;
    title: string;
    description: string;
}

export interface ScenarioOutcomes {
    success: string;
    failure: string;
}

export interface ScenarioFailureCondition {
    id: string;
    description: string;
}

export interface Scenario {
    id: string;
    title: string;
    systemPromptIntro: string;
    openingNarration: string;
    /** Static 512x512 environment art shown before the first DM-generated scene image */
    initialSceneImageUrl: string;
    suggestedClasses: string[];
    lorePackId: string;
    recommendedPartySize: number;
    startingLocation?: ScenarioStartingLocation;
    /** When true, levels are pre-generated from constraint packs and revealed selectively */
    useBlueprintLevels?: boolean;
    /** Logical level id where the scenario begins (defaults to startingLocation id's level) */
    startingLevelId?: string;
    primaryObjective: ScenarioObjective;
    subquestObjectives: ScenarioObjective[];
    outcomes: ScenarioOutcomes;
    failureConditions: ScenarioFailureCondition[];
}

export type LevelKind = 'outdoor' | 'town' | 'dungeon';

export interface LevelDefinition {
    id: string;
    label: string;
    kind: LevelKind;
    startingRoomId: string;
    /** Feet per grid square (default 5 dungeon, 10 outdoor/town) */
    feetPerSquare?: number;
}

export interface RequiredRoom {
    levelId: string;
    roomId: string;
    label: string;
    appearance: MapRegionAppearance;
    widthFt: number;
    heightFt?: number;
    diameterFt?: number;
    /** When true, room must exist but placement may vary */
    optional?: boolean;
}

export interface RequiredAdjacency {
    levelId: string;
    from: string;
    to: string;
    connectionType?: 'door' | 'open' | 'secret' | 'stairs';
    direction?: 'n' | 's' | 'e' | 'w';
    /** When false, the edge exists on the map but cannot be crossed until changed. */
    passable?: boolean;
    /** Initial door/gate state; defaults from connectionType when omitted. */
    doorOpen?: boolean;
}

export interface RequiredLandmark {
    levelId: string;
    roomId: string;
    kind: MapLandmarkKind;
    orientation?: 'ns' | 'ew';
}

export interface LevelTransition {
    fromLevelId: string;
    fromRoomId: string;
    toLevelId: string;
    toRoomId: string;
    direction?: 'up' | 'down' | 'enter' | 'exit';
    label?: string;
}

export interface ContentBudget {
    minMonsters?: number;
    maxMonsters?: number;
    minTraps?: number;
    maxTraps?: number;
    minTreasure?: number;
    maxTreasure?: number;
    minPuzzles?: number;
    maxPuzzles?: number;
}

export interface ScenarioLevelConstraints {
    schemaVersion: 1;
    scenarioId: string;
    levels: LevelDefinition[];
    requiredRooms: RequiredRoom[];
    requiredAdjacencies: RequiredAdjacency[];
    requiredLandmarks?: RequiredLandmark[];
    levelTransitions: LevelTransition[];
    contentBudgets?: Partial<Record<string, ContentBudget>>;
}

export interface BlueprintRoom {
    id: string;
    label: string;
    appearance: MapRegionAppearance;
    /** Graph layout coordinates */
    x: number;
    y: number;
    widthFt: number;
    heightFt: number;
}

export interface BlueprintConnection {
    from: string;
    to: string;
    doorOpen?: boolean;
    secret?: boolean;
    direction?: 'n' | 's' | 'e' | 'w';
}

export type BlueprintEntityKind =
    | 'monster'
    | 'treasure'
    | 'trap'
    | 'puzzle'
    | 'landmark'
    | 'secretDoor'
    | 'tunnel'
    | 'structure';

export interface BlueprintEntity {
    id: string;
    kind: BlueprintEntityKind;
    roomId: string;
    label: string;
    count?: number;
    entityId?: string;
}

/** Pre-baked tile geometry for a level variant (skips procedural carving). */
export interface AuthoredTileGrid {
    width: number;
    height: number;
    tiles: number[];
    regions: Record<string, MapRegion>;
    /** Sorted "from|to" connection id → door tile */
    doorTiles?: Record<string, { x: number; y: number }>;
    /** entity id → marker tile position */
    entityTiles?: Record<string, { x: number; y: number }>;
}

export interface LevelBlueprint {
    levelId: string;
    generatedAt: number;
    seed: string;
    /** Static map bank variant id (e.g. "a") when authored */
    variantId?: string;
    /** Authored map schema version for tile grids */
    mapVersion?: number;
    /** When set, exploration map uses this grid instead of procedural carving */
    authoredTileGrid?: AuthoredTileGrid;
    rooms: BlueprintRoom[];
    connections: BlueprintConnection[];
    entities: BlueprintEntity[];
}

export type EntityRuntimeState =
    | 'hidden'
    | 'discovered'
    | 'active'
    | 'defeated'
    | 'looted'
    | 'disarmed'
    | 'solved'
    | 'opened';

export interface LevelRevealState {
    revealedRoomIds: string[];
    revealedBySlot: Record<string, string[]>;
    entityStates: Record<string, EntityRuntimeState>;
}

export interface CampaignLevelState {
    blueprint: LevelBlueprint;
    revealState: LevelRevealState;
    /** Selected static map variant when level was first generated */
    variantId?: string;
}

export interface CampaignLevelsState {
    activeLevelId: string;
    levelsById: Record<string, CampaignLevelState>;
    mode: 'blueprint' | 'incremental';
}

export interface ScenarioObjectiveProgress {
    primaryComplete: boolean;
    subquestsComplete: string[];
    revealedObjectiveIds: string[];
    /** Player-added objectives from OOC table requests (not in scenario JSON) */
    customObjectives?: ScenarioObjective[];
    outcome?: 'success' | 'failure';
    epilogueDelivered?: boolean;
}

export interface MapLocation {
    id: string;
    label: string;
    x: number;
    y: number;
}

export interface MapConnection {
    from: string;
    to: string;
    /** true when the door between these areas is open */
    doorOpen?: boolean;
}

export interface MapPresence {
    entityId: string;
    label: string;
    count: number;
}

export type MapLandmarkKind = 'ravine' | 'tree' | 'water' | 'stairs';

export interface MapLandmark {
    kind: MapLandmarkKind;
    /** For ravines, streams, etc. */
    orientation?: 'ns' | 'ew';
}

/** Row-major tile grid: 0=void, 1=floor, 2=wall, 3=door */
export interface MapGrid {
    width: number;
    height: number;
    tiles: number[];
}

export interface MapRegion {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface MapEntityMarker {
    entityId: string;
    kind: BlueprintEntityKind;
    label: string;
    state: EntityRuntimeState;
}

export interface ExplorationMap {
    locations: Record<string, MapLocation>;
    connections: MapConnection[];
    /** Slot index (string key) → current location id */
    positions: Record<string, string>;
    /** Slot index (string key) → location ids that player has mapped */
    exploredBySlot: Record<string, string[]>;
    grid?: MapGrid;
    regions?: Record<string, MapRegion>;
    /** Sorted "from|to" connection id → door tile on the grid */
    doorTiles?: Record<string, { x: number; y: number }>;
    /** Creatures/NPCs currently in a mapped location */
    presences?: Record<string, MapPresence[]>;
    /** Notable terrain or set dressing per location (ravine, tree, etc.) */
    landmarks?: Record<string, MapLandmark[]>;
    /** Visual style per location on the tile map */
    regionAppearance?: Record<string, MapRegionAppearance>;
    /** Vertical map layer per location (0 = surface; negative = below) */
    locationLevels?: Record<string, number>;
    /** Blueprint mode: salient structures per room (rendered when discovered) */
    entityMarkers?: Record<string, MapEntityMarker[]>;
    /** Blueprint mode: active logical level id for this projection */
    blueprintLevelId?: string;
}

export interface PendingImage {
    prompt: string;
    status: 'pending' | 'ready' | 'failed';
    url?: string;
    /** Thread that generated this image. Used to filter the image per-slot. */
    threadId?: string;
}

export interface VisualEntity {
    id: string;
    label: string;
    appearance: string;
    lastSeenAt?: number;
    /** First scene image URL where this entity appeared; Flux reference after that. */
    referenceImageUrl?: string;
}

import type { SceneImageSize } from './sceneImageConfig';
import type { GameDifficulty } from './difficulty';

export type { SceneImageSize, GameDifficulty };

export interface DndGameState {
    scenarioId: string;
    /** easy = legacy soft play; medium/hard enforce real HP loss and death. */
    difficulty?: GameDifficulty;
    objectiveProgress?: ScenarioObjectiveProgress;
    sheets: Record<string, CharacterSheet>;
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
}

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI?: boolean;
}

export interface GameRecord {
    gameId: string;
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
      }
    | { type: 'pauseRequest'; gameId: string; playerId: string }
    | { type: 'pauseAck'; gameId: string; playerId: string };
