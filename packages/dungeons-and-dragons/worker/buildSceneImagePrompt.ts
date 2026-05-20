import type { CharacterSheet, GameRecord } from '../src/lib/game/types';
import { entityMatchesPrompt } from '../src/lib/game/visual/visualRegistry';

const SCENE_IMAGE_STYLE =
    'Fantasy tabletop illustration, painterly, muted earth tones, consistent character design, no text, no UI';

const FLUX_PROMPT_MAX = 2048;

function formatPcLine(sheet: CharacterSheet): string {
    const gender = sheet.gender?.trim();
    const genderPart = gender ? `${gender} ` : '';
    return `${sheet.name}: ${genderPart}${sheet.race} ${sheet.class}`;
}

export function buildSceneImagePrompt(
    game: GameRecord,
    dmPrompt: string,
    presentSlots?: number[]
): string {
    const parts: string[] = [SCENE_IMAGE_STYLE];

    const slots =
        presentSlots ??
        Object.keys(game.dnd.sheets)
            .map((k) => parseInt(k, 10))
            .filter((n) => !Number.isNaN(n));

    const pcLines: string[] = [];
    for (const slot of slots) {
        const sheet = game.dnd.sheets[String(slot)];
        if (sheet) pcLines.push(formatPcLine(sheet));
    }
    if (pcLines.length) {
        parts.push('Player characters: ' + pcLines.join('; '));
    }

    const registry = game.dnd.visualRegistry;
    if (registry) {
        const matched = Object.values(registry).filter((e) => entityMatchesPrompt(e, dmPrompt));
        matched.sort((a, b) => (a.lastSeenAt ?? 0) - (b.lastSeenAt ?? 0));
        for (const entity of matched) {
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
