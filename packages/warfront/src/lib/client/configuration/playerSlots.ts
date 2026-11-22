import type { AiDifficulty, MatchMode, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { DEFAULT_AI_DIFFICULTY, WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { getPlayerDefaultName } from '#lib/game/constants/playerConfigs.js';
import { applyTeamPreset, balancedTeamId, maxTeamCount, setSlotTeamId } from '#lib/game/teams/teams.js';

export function getNextSlotIndex(slots: PlayerSlot[]): number {
    const used = new Set(slots.map(s => s.slotIndex));
    for (let i = 0; i < WARFRONT_CONSTANTS.MAX_PLAYERS; i++) {
        if (!used.has(i)) return i;
    }
    return WARFRONT_CONSTANTS.MAX_PLAYERS - 1;
}

export function createDefaultSlots(playerName: string): PlayerSlot[] {
    return [
        { slotIndex: 0, type: 'Set', name: playerName, teamId: 0, spawnIndex: 0 },
        {
            slotIndex: 1,
            type: 'AI',
            name: getPlayerDefaultName(1),
            difficulty: DEFAULT_AI_DIFFICULTY,
            teamId: 1,
            spawnIndex: 1
        }
    ];
}

function newSlotTeamId(slots: PlayerSlot[], idx: number, maxPlayers: number, matchMode: MatchMode): number {
    return matchMode === 'teams' ? balancedTeamId(slots, maxTeamCount(maxPlayers)) : idx;
}

/** New AIs match the difficulty already chosen for the other AI commanders. */
function newAiDifficulty(slots: PlayerSlot[]): AiDifficulty {
    const lastAi = [...slots].reverse().find(s => s.type === 'AI' && s.difficulty);
    return lastAi?.difficulty ?? DEFAULT_AI_DIFFICULTY;
}

/** `maxPlayers` is the selected arena's capacity (defaults to the global cap). */
export function addOpenSlot(
    slots: PlayerSlot[],
    maxPlayers: number = WARFRONT_CONSTANTS.MAX_PLAYERS,
    matchMode: MatchMode = 'ffa'
): PlayerSlot[] | null {
    if (slots.length >= maxPlayers) return null;
    const idx = getNextSlotIndex(slots);
    return [...slots, { slotIndex: idx, type: 'Open', teamId: newSlotTeamId(slots, idx, maxPlayers, matchMode) }];
}

export function addAISlot(
    slots: PlayerSlot[],
    maxPlayers: number = WARFRONT_CONSTANTS.MAX_PLAYERS,
    matchMode: MatchMode = 'ffa'
): PlayerSlot[] | null {
    if (slots.length >= maxPlayers) return null;
    const idx = getNextSlotIndex(slots);
    return [
        ...slots,
        {
            slotIndex: idx,
            type: 'AI',
            name: getPlayerDefaultName(idx),
            difficulty: newAiDifficulty(slots),
            teamId: newSlotTeamId(slots, idx, maxPlayers, matchMode)
        }
    ];
}

export function removeSlot(slots: PlayerSlot[], slotIndex: number): PlayerSlot[] | null {
    if (slotIndex === 0 || slots.length <= WARFRONT_CONSTANTS.MIN_PLAYERS) return null;
    return slots.filter(s => s.slotIndex !== slotIndex);
}

export function setSlotDifficulty(slots: PlayerSlot[], slotIndex: number, difficulty: AiDifficulty): PlayerSlot[] {
    return slots.map(s => (s.slotIndex === slotIndex ? { ...s, difficulty } : s));
}

export function setSlot0Name(slots: PlayerSlot[], name: string): PlayerSlot[] {
    return slots.map(slot => (slot.slotIndex === 0 && slot.type === 'Set' ? { ...slot, name } : slot));
}

export { applyTeamPreset, setSlotTeamId };
