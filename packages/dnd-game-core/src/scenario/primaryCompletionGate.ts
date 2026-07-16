import type { BookkeepingDiff } from '../bookkeeping/schema';
import type { GameRecord, Scenario } from '../types';
import type { PrimaryCompletionGate } from './types';

export function isPrimaryCompletionGateSatisfied(game: GameRecord, gate: PrimaryCompletionGate | undefined): boolean {
    if (!gate) return true;

    if (gate.requiredActiveLevelIds?.length) {
        const activeLevelId = game.dnd.campaignLevels?.activeLevelId;
        if (!activeLevelId || !gate.requiredActiveLevelIds.includes(activeLevelId)) {
            return false;
        }
    }

    if (gate.requiredRoomIds?.length) {
        const positions = game.dnd.explorationMap?.positions ?? {};
        const occupied = Object.values(positions)
            .map(roomId => roomId?.trim())
            .filter((roomId): roomId is string => Boolean(roomId));
        const required = new Set(gate.requiredRoomIds);
        if (!occupied.some(roomId => required.has(roomId))) {
            return false;
        }
    }

    if (gate.requiredInventoryContains) {
        const needle = gate.requiredInventoryContains.toLowerCase();
        const hasItem = Object.values(game.dnd.sheets).some(sheet =>
            sheet.inventory.some(
                item => item.id.toLowerCase().includes(needle) || item.name.toLowerCase().includes(needle)
            )
        );
        if (!hasItem) return false;
    }

    return true;
}

export function stripUnmetPrimaryCompletion(
    diff: BookkeepingDiff,
    game: GameRecord,
    scenario: Scenario | undefined
): { diff: BookkeepingDiff; stripped: boolean } {
    if (!diff.objectiveUpdate?.primaryComplete) {
        return { diff, stripped: false };
    }
    if (!scenario?.primaryCompletionGate) {
        return { diff, stripped: false };
    }
    if (isPrimaryCompletionGateSatisfied(game, scenario.primaryCompletionGate)) {
        return { diff, stripped: false };
    }

    const { primaryComplete: _removed, ...restUpdate } = diff.objectiveUpdate;
    const hasOtherFields = Object.values(restUpdate).some(value => {
        if (value === undefined || value === null) return false;
        if (Array.isArray(value)) return value.length > 0;
        return true;
    });

    return {
        diff: {
            ...diff,
            objectiveUpdate: hasOtherFields ? restUpdate : undefined
        },
        stripped: true
    };
}

export function formatPrimaryCompletionGateForPrompt(scenario: Scenario | undefined): string {
    const gate = scenario?.primaryCompletionGate;
    if (!gate) return '';

    const parts: string[] = [];
    if (gate.requiredInventoryContains) {
        parts.push(`a PC must carry an item matching "${gate.requiredInventoryContains}" in inventory`);
    }
    if (gate.requiredActiveLevelIds?.length) {
        parts.push(`the party must be on level id(s): ${gate.requiredActiveLevelIds.join(', ')}`);
    }
    if (gate.requiredRoomIds?.length) {
        parts.push(`at least one PC must occupy room id(s): ${gate.requiredRoomIds.join(', ')}`);
    }
    if (parts.length === 0) return '';

    return `\nPRIMARY COMPLETION GATE (do not set primaryComplete or list the primary id in objectivesComplete until ALL are true): ${parts.join('; ')}.`;
}
