import type { ChatMessage } from '../chat/types';
import { wwikIntentFromBatch } from '../chat/oocIntent';
import type { GameDifficulty, GameRecord } from '../game/types';
import { wwikDcForDifficulty } from '../game/difficulty';
import type { CharacterSheet } from '../character/types';
import { emptyBeatPlan, type PlayerBeatPlan } from '../turn/plan/playerBeatPlan';
import { skillAbility, type WwikSkill } from './skills';
import { skillCheckBonus } from './dnd5eModifiers';

export function buildWwikBeatPlan(input: {
    userBatch: ChatMessage[];
    sheet: CharacterSheet;
    difficulty: GameDifficulty;
}): PlayerBeatPlan {
    const wwik = wwikIntentFromBatch(input.userBatch);
    if (!wwik) return emptyBeatPlan();

    const slot = input.userBatch.find((m) => m.oocIntent?.type === 'wwik')?.authorSlot;
    const sheetId = typeof slot === 'number' ? String(slot) : input.sheet.id;

    const dc = wwikDcForDifficulty(input.difficulty);
    const ability = skillAbility(wwik.skill);
    const modifier = skillCheckBonus(input.sheet, wwik.skill);

    return {
        movement: { status: 'none' },
        rolls: [
            {
                id: 'wwik1',
                label: `${wwik.skill} check (WWIK)`,
                kind: 'check',
                sheetId,
                ability,
                modifier,
                dc
            }
        ]
    };
}

export function wwikRequestingSlot(userBatch: ChatMessage[]): number | undefined {
    const message = userBatch.find((m) => m.oocIntent?.type === 'wwik');
    return typeof message?.authorSlot === 'number' ? message.authorSlot : undefined;
}

export function roomLabelForSlot(game: GameRecord, slot: number): string | undefined {
    const map = game.dnd.explorationMap;
    if (!map) return undefined;
    const roomId = map.positions[String(slot)]?.trim();
    if (!roomId) return undefined;
    return map.locations[roomId]?.label?.trim() || roomId;
}

export function buildWwikRagQuery(input: {
    userBatch: ChatMessage[];
    game: GameRecord;
    ragBias?: string;
}): string {
    const wwik = wwikIntentFromBatch(input.userBatch);
    if (!wwik) return '';

    const slot = wwikRequestingSlot(input.userBatch);
    const roomContext =
        slot != null ? roomLabelForSlot(input.game, slot) : undefined;

    return [wwik.skill, wwik.topic, input.ragBias, roomContext].filter(Boolean).join(' ');
}

export function wwikSkillLabel(skill: WwikSkill): string {
    return skill;
}
