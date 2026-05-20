import type { CharacterSheet, GameRecord } from '../src/lib/game/types';
import {
    appearanceForSheet,
    pcVisualEntityId
} from '../src/lib/game/character/characterPortraitAppearance';
import { entityMatchesPrompt } from '../src/lib/game/visual/visualRegistry';

const SCENE_IMAGE_STYLE =
    'Fantasy tabletop illustration, painterly, consistent character design, combat may show blood wounds and visceral detail when violent, no text, no UI';

const APPEARANCE_CONSISTENCY =
    'Keep each PC face body type hair and clothing identical to their locked appearance; do not redesign outfits between scenes';

const FLUX_PROMPT_MAX = 2048;

function formatPcLine(sheet: CharacterSheet): string {
    const gender = sheet.gender?.trim();
    const genderPart = gender ? `${gender} ` : '';
    return `${sheet.name}: ${genderPart}${sheet.race} ${sheet.class}`;
}

function pcAppearanceForScene(
    game: GameRecord,
    sheet: CharacterSheet
): string {
    const registryId = pcVisualEntityId(sheet.ownerSlot);
    const fromRegistry = game.dnd.visualRegistry?.[registryId]?.appearance?.trim();
    if (fromRegistry) return fromRegistry;
    return appearanceForSheet(sheet.race, sheet.class, sheet.gender);
}

export function buildSceneImagePrompt(
    game: GameRecord,
    dmPrompt: string,
    presentSlots?: number[]
): string {
    const parts: string[] = [SCENE_IMAGE_STYLE, APPEARANCE_CONSISTENCY];

    const slots =
        presentSlots ??
        Object.keys(game.dnd.sheets)
            .map((k) => parseInt(k, 10))
            .filter((n) => !Number.isNaN(n));

    const pcLines: string[] = [];
    const presentSheets: CharacterSheet[] = [];
    for (const slot of slots) {
        const sheet = game.dnd.sheets[String(slot)];
        if (sheet) {
            presentSheets.push(sheet);
            pcLines.push(formatPcLine(sheet));
        }
    }
    if (pcLines.length) {
        parts.push('Player characters: ' + pcLines.join('; '));
    }

    for (const sheet of presentSheets) {
        parts.push(`${sheet.name}: ${pcAppearanceForScene(game, sheet)}`);
    }

    const registry = game.dnd.visualRegistry;
    if (registry) {
        const presentPcIds = new Set(presentSheets.map((s) => pcVisualEntityId(s.ownerSlot)));
        const npcMatched = Object.values(registry).filter(
            (e) => !presentPcIds.has(e.id) && entityMatchesPrompt(e, dmPrompt)
        );
        npcMatched.sort((a, b) => (a.lastSeenAt ?? 0) - (b.lastSeenAt ?? 0));
        for (const entity of npcMatched) {
            parts.push(`${entity.label}: ${entity.appearance}`);
        }
    }

    parts.push(dmPrompt.trim());

    let prompt = parts.join('. ');
    if (prompt.length > FLUX_PROMPT_MAX) {
        prompt = prompt.slice(0, FLUX_PROMPT_MAX);
    }
    return prompt;
}
