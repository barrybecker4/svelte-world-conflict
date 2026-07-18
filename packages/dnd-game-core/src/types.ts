/** Barrel re-export — prefer domain modules (`character/types`, `map/types`, …) for new code. */

export type { PlayerSetup, Abilities, Item, Spell, SpellSlots, CharacterSheet } from './character/types';

export type { EventKind, GameEvent, EventLog } from './event/types';

export type { PartyGroup, PartyLayout } from './party/types';

export type { CompanionStatus, CompanionRecord, CompanionRoster } from './companion/types';

export type {
    ForceStatus,
    ForceQuality,
    ForceMorale,
    ForceRecord,
    ForceRoster
} from './force/types';

export type { ChatAuthor, ChatKind, ChatMessage } from './chat/types';

export type {
    ScenarioStartingLocation,
    ScenarioObjective,
    ScenarioOutcomes,
    ScenarioFailureCondition,
    PrimaryCompletionGate,
    Scenario,
    ScenarioObjectiveProgress
} from './scenario/types';

export type {
    LevelKind,
    LevelDefinition,
    RequiredRoom,
    RequiredAdjacency,
    RequiredLandmark,
    LevelTransition,
    ContentBudget,
    ScenarioLevelConstraints,
    BlueprintRoom,
    BlueprintConnection,
    BlueprintEntityKind,
    BlueprintEntity,
    AuthoredTileGrid,
    LevelBlueprint,
    EntityRuntimeState,
    LevelRevealState,
    CampaignLevelState,
    CampaignLevelsState
} from './level/types';

export type {
    MapRegionAppearance,
    MapLocation,
    MapConnection,
    MapPresence,
    MapLandmarkKind,
    MapLandmark,
    MapGrid,
    MapRegion,
    MapEntityMarker,
    ExplorationMap,
    PendingImage,
    VisualEntity
} from './map/types';

export type {
    GameStatus,
    DndGameState,
    Player,
    GameRecord,
    OpenGameInfo,
    OpenGamesList,
    DndOutgoingMessage,
    SceneImageSize,
    GameDifficulty,
    NarrativeVerbosity,
    RollTheaterState,
    TheaterRollBatch,
    TheaterRollEntry,
    TheaterRollFlair,
    PendingLevelUp,
    LevelUpStep
} from './game/types';
