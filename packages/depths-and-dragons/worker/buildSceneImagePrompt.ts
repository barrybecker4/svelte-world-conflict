import type { CharacterSheet, GameRecord } from '../src/lib/game/types';
import {
    appearanceForSheet,
    pcVisualEntityId
} from '../src/lib/game/character/characterPortraitAppearance';
import { entityMatchesPrompt } from '../src/lib/game/visual/visualRegistry';
import type { SceneImageReference } from './image/sceneImageReferences';

const SCENE_IMAGE_STYLE =
    'Realistic cinematic fantasy illustration, mood-rich lighting, consistent character design, combat may show blood and visceral detail when violent, no text, no UI';

const APPEARANCE_CONSISTENCY =
    'Keep each PC face body type hair and clothing identical to their locked appearance; do not redesign outfits between scenes';

const REF_SCENE_STYLE =
    'Realistic cinematic fantasy illustration, painterly, mood-rich lighting, no text, no UI';

const REF_BINDING_PREFIX =
    'Each reference image shows the exact species, race, face, hair, body type, and clothing to preserve. ' +
    'Non-human species (e.g. dragonborn scales/horns/tail, tiefling horns/tail, dwarf stature, elf ears, half-orc tusks) ' +
    'must be reproduced faithfully — do not replace any character with a human. Do not redesign outfits or faces.';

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

function formatReferenceLine(reference: SceneImageReference, index: number): string {
    const subject = reference.description?.trim()
        ? `${reference.label}, a ${reference.description.trim()}`
        : reference.label;
    return (
        `Image ${index} (input_image_${index}) shows ${subject}; ` +
        `preserve their exact species, face, hair, body type, clothing colors, and silhouette ` +
        `from input_image_${index}`
    );
}

function buildReferencePrompt(
    references: SceneImageReference[],
    dmPrompt: string,
    presentSheets: CharacterSheet[]
): string {
    const refLines = references.map((r, i) => formatReferenceLine(r, i));
    const subjectPlacement =
        references.length > 1
            ? `Place the subjects from ${references.map((_, i) => `input_image_${i}`).join(' and ')} in the scene. `
            : references.length === 1
              ? 'Place the subject from input_image_0 in the scene. '
              : '';
    const namePlacement =
        presentSheets.length > 0
            ? `Present: ${presentSheets.map((s) => s.name).join(', ')}. `
            : '';
    const scene = dmPrompt.trim() || 'cinematic fantasy scene';
    const core = [
        REF_SCENE_STYLE,
        REF_BINDING_PREFIX,
        refLines.join('. '),
        `${subjectPlacement}${namePlacement}Scene composition only (poses lighting environment action—do not describe or change character outfits): ${scene}`
    ].join('. ');
    if (core.length <= FLUX_PROMPT_MAX) return core;
    const head = [
        REF_SCENE_STYLE,
        REF_BINDING_PREFIX,
        refLines.join('. ')
    ].join('. ');
    const budget = FLUX_PROMPT_MAX - head.length - 80;
    const trimmedScene =
        budget > 40 ? scene.slice(0, budget) : 'fantasy adventure scene';
    return `${head}. ${namePlacement}Scene composition only: ${trimmedScene}`;
}

export function buildSceneImagePrompt(
    game: GameRecord,
    dmPrompt: string,
    presentSlots?: number[],
    references?: SceneImageReference[]
): string {
    const slots =
        presentSlots ??
        Object.keys(game.dnd.sheets)
            .map((k) => parseInt(k, 10))
            .filter((n) => !Number.isNaN(n));

    const presentSheets: CharacterSheet[] = [];
    for (const slot of slots) {
        const sheet = game.dnd.sheets[String(slot)];
        if (sheet) presentSheets.push(sheet);
    }

    if (references?.length) {
        return buildReferencePrompt(references, dmPrompt, presentSheets);
    }

    const parts: string[] = [SCENE_IMAGE_STYLE, APPEARANCE_CONSISTENCY];

    const pcLines: string[] = presentSheets.map(formatPcLine);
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

const MODERATION_SOFTEN_RE =
    /\b(blood(?:y|ied|shed)?|gore|visceral|guts|entrails|decapitat\w*|dismember\w*|mutilat\w*|eviscerat\w*)\b/gi;

/** Strip terms that often trigger Workers AI moderation while keeping scene intent. */
export function softenSceneImagePrompt(prompt: string): string {
    return prompt.replace(MODERATION_SOFTEN_RE, 'injury').replace(/\s{2,}/g, ' ').trim();
}
