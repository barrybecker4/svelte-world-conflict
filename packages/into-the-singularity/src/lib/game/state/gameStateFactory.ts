import type { GameState, GameConfiguration, PlayerSetup, PlayerSlot, PlayerRecord, Company } from '#lib/game/types.js';
import { AI_COMPANY_PRESET_STANCES, normalizeAiCompanyPreset, normalizeAiStance } from '#lib/game/constants/index.js';
import { TimeControlImpl } from '#lib/game/time/TimeControl.js';
import { createCompany } from '#lib/game/company/companyInit.js';
import { getRandomAISetup } from '#lib/game/ai/aiSetup.js';
import { applyCompanyPresetInitialization } from '#lib/game/ai/shared/companyPresetInitialization.js';
import { BLACK_SWAN_EVENTS } from '#lib/game/events/eventCatalog.js';
import { createInitialMacroState } from '#lib/game/state/initialMacroState.js';
import { normalizeGameConfiguration } from '#lib/game/state/normalizeGameConfiguration.js';
import {
    resetLiveTechMilestoneCatalogToBaseline,
    snapshotBaselineTechMilestoneCatalogForNewGame
} from '#lib/game/techTree/techMilestoneCatalogSync.js';

function findAISlotForPlayer(player: PlayerRecord, playerSlots: PlayerSlot[]): PlayerSlot | undefined {
    return playerSlots.find(slot => slot.slotIndex === player.slotIndex && slot.type === 'AI');
}

function getOrCreatePlayerSetup(
    player: PlayerRecord,
    playerSetups: Map<number, PlayerSetup>,
    aiSlot: PlayerSlot | undefined,
    config: GameConfiguration
): PlayerSetup | undefined {
    const setup = playerSetups.get(player.slotIndex!);
    if (setup) return setup;
    if (!player.isAI) return undefined;
    const companyName = player.name ?? aiSlot?.name ?? `AI Company ${player.slotIndex! + 1}`;
    return getRandomAISetup(
        companyName,
        aiSlot?.difficulty ?? config.aiDifficulty ?? 'medium',
        aiSlot?.aiCompanyPreset
    );
}

function createCompanyForPlayer(
    player: PlayerRecord,
    setup: PlayerSetup,
    config: GameConfiguration,
    aiSlot: PlayerSlot | undefined
) {
    const company = createCompany(setup, config, player.playerId);
    if (player.isAI) {
        company.isAI = true;
        company.aiDifficulty = aiSlot?.difficulty ?? config.aiDifficulty ?? 'medium';
        company.aiCompanyPreset = normalizeAiCompanyPreset(aiSlot?.aiCompanyPreset);
        company.aiStance = company.aiCompanyPreset
            ? AI_COMPANY_PRESET_STANCES[company.aiCompanyPreset]
            : normalizeAiStance(aiSlot?.stance);
        if (company.aiCompanyPreset) {
            applyCompanyPresetInitialization(company, company.aiCompanyPreset);
        }
    }
    return company;
}

function applyPlayerVoteIfHuman(player: PlayerRecord, timeControl: TimeControlImpl, baseTimeRate: number): void {
    if (player.isAI) return;
    timeControl.setPlayerVote(player.playerId, baseTimeRate);
}

function addCompanyForPlayer(
    player: PlayerRecord,
    playerSlots: PlayerSlot[],
    playerSetups: Map<number, PlayerSetup>,
    config: GameConfiguration,
    companies: Map<string, Company>,
    timeControl: TimeControlImpl
): void {
    if (player.slotIndex === undefined) return;
    const aiSlot = findAISlotForPlayer(player, playerSlots);
    const setup = getOrCreatePlayerSetup(player, playerSetups, aiSlot, config);
    if (!setup) return;
    const company = createCompanyForPlayer(player, setup, config, aiSlot);
    companies.set(company.id, company);
    player.companyId = company.id;
    applyPlayerVoteIfHuman(player, timeControl, config.baseTimeRate);
}

export function createInitialGameState(
    config: GameConfiguration,
    playerSetup: PlayerSetup,
    playerId: string
): GameState {
    config = normalizeGameConfiguration(config);
    resetLiveTechMilestoneCatalogToBaseline();
    const macro = createInitialMacroState(config);
    const timeControl = new TimeControlImpl(config.baseTimeRate, config.maxTimeRate);
    const company = createCompany(playerSetup, config, playerId);
    const gameState: GameState = {
        config,
        macro,
        companies: new Map([[company.id, company]]),
        events: BLACK_SWAN_EVENTS,
        eventLog: [],
        proposals: new Map(),
        alliances: [],
        techMilestones: snapshotBaselineTechMilestoneCatalogForNewGame(),
        currentDate: new Date(config.startDate),
        tickCount: 0,
        timeControl,
        macroHistory: []
    };
    timeControl.setPlayerVote(playerId, config.baseTimeRate);
    return gameState;
}

export function createInitialGameStateFromSlots(
    config: GameConfiguration,
    playerSlots: PlayerSlot[],
    players: PlayerRecord[],
    playerSetups: Map<number, PlayerSetup>
): GameState {
    config = normalizeGameConfiguration(config);
    resetLiveTechMilestoneCatalogToBaseline();
    const macro = createInitialMacroState(config);
    const timeControl = new TimeControlImpl(config.baseTimeRate, config.maxTimeRate);
    const companies = new Map<string, Company>();

    for (const player of players) {
        addCompanyForPlayer(player, playerSlots, playerSetups, config, companies, timeControl);
    }

    const state: GameState = {
        config,
        macro,
        companies,
        events: BLACK_SWAN_EVENTS,
        eventLog: [],
        proposals: new Map(),
        alliances: [],
        techMilestones: snapshotBaselineTechMilestoneCatalogForNewGame(),
        currentDate: new Date(config.startDate),
        tickCount: 0,
        timeControl,
        macroHistory: []
    };
    return state;
}
