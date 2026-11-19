import { json } from '@sveltejs/kit';
import { validateGameConfig, validatePlayerSetup } from '#lib/server/api-utils.js';
import { getRandomAISetup } from '#lib/game/ai/aiSetup.js';
import type { GameConfiguration, PlayerSetup, PlayerSlot, PlayerRecord, GameState } from '#lib/game/types.js';
import type { PlayerLike } from 'multiplayer-framework/shared';
import { findDuplicatePlayerName } from 'multiplayer-framework/shared';
import { DEFAULT_MIN_PLAYERS } from '#lib/game/constants/index.js';
import {
    DEFAULT_AI_DIFFICULTY,
    AI_COMPANY_PRESET_STANCES,
    normalizeAiCompanyPreset,
    normalizeAiStance
} from '#lib/game/constants/index.js';

export type NewGameBody = {
    playerName: string;
    playerSetup: PlayerSetup;
    config: GameConfiguration;
    playerSlots: PlayerSlot[];
};

export function validateNewGameBody(body: NewGameBody): Response | null {
    if (!body.playerName?.trim()) {
        return json({ error: 'Player name is required' }, { status: 400 });
    }
    if (!body.playerSlots || body.playerSlots.length < DEFAULT_MIN_PLAYERS) {
        return json({ error: `At least ${DEFAULT_MIN_PLAYERS} players are required` }, { status: 400 });
    }
    const configValidation = validateGameConfig(body.config);
    if (!configValidation.valid) {
        return json({ error: configValidation.error }, { status: 400 });
    }
    const setupValidation = validatePlayerSetup(body.playerSetup);
    if (!setupValidation.valid) {
        return json({ error: setupValidation.error }, { status: 400 });
    }
    return null;
}

export function computeGameStatusAndType(playerSlots: PlayerSlot[]): {
    gameStatus: 'PENDING' | 'ACTIVE';
    gameType: 'MULTIPLAYER' | 'AI';
} {
    const hasOpenSlots = playerSlots.some(slot => slot.type === 'Open');
    const gameStatus = hasOpenSlots ? 'PENDING' : 'ACTIVE';
    const hasAi = playerSlots.some(s => s.type === 'AI');
    const gameType = hasOpenSlots ? 'MULTIPLAYER' : hasAi ? 'AI' : 'MULTIPLAYER';
    return { gameStatus, gameType };
}

export function normalizePlayerSlotsForCreate(playerSlots: PlayerSlot[]): PlayerSlot[] {
    return playerSlots.map(slot => {
        if (slot.type !== 'AI') return slot;
        const aiCompanyPreset = normalizeAiCompanyPreset(slot.aiCompanyPreset);
        const difficulty =
            slot.difficulty === 'easy' || slot.difficulty === 'medium' || slot.difficulty === 'hard'
                ? slot.difficulty
                : DEFAULT_AI_DIFFICULTY;
        const stance = aiCompanyPreset ? AI_COMPANY_PRESET_STANCES[aiCompanyPreset] : normalizeAiStance(slot.stance);
        return {
            ...slot,
            aiCompanyPreset,
            difficulty,
            stance
        };
    });
}

export function validateNoDuplicatePlayerNames(players: PlayerRecord[]): Response | null {
    for (let index = 0; index < players.length; index++) {
        const previous = players.slice(0, index) as unknown as PlayerLike[];
        const duplicate = findDuplicatePlayerName(players[index].name, previous);
        if (duplicate) {
            return json(
                {
                    error: `Duplicate player name: "${players[index].name}" is already taken`
                },
                { status: 400 }
            );
        }
    }
    return null;
}

export function buildPlayerSetups(
    playerSlots: PlayerSlot[],
    creatorSetup: PlayerSetup,
    players: PlayerRecord[]
): Map<number, PlayerSetup> {
    const playerSetups = new Map<number, PlayerSetup>();
    playerSetups.set(0, creatorSetup);

    for (const player of players) {
        if (!player.isAI || player.slotIndex === undefined || playerSetups.has(player.slotIndex)) {
            continue;
        }
        const aiSlot = playerSlots.find(s => s.slotIndex === player.slotIndex && s.type === 'AI');
        const baseName = aiSlot?.name ?? `AI Company ${player.slotIndex + 1}`;
        const companyName = player.name || baseName;
        playerSetups.set(
            player.slotIndex,
            getRandomAISetup(companyName, aiSlot?.difficulty ?? 'medium', aiSlot?.aiCompanyPreset)
        );
    }
    return playerSetups;
}

export function syncCompanyIdsOntoPlayers(gameState: GameState | null, players: PlayerRecord[]): void {
    if (!gameState?.companies) {
        return;
    }
    const companies = gameState.companies;
    for (const company of companies.values()) {
        const player = players.find(p => p.playerId === company.founderId);
        if (player) {
            player.companyId = company.id;
        }
    }
}
