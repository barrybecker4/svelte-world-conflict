import type { CharacterSheet, GameRecord } from '@dnd/game-core/types';
import {
    appearanceForSheet,
    pcVisualEntityId
} from '@dnd/game-core/character/visuals/characterPortraitAppearance';
import { entityMatchesPrompt } from '@dnd/game-core/visual/visualRegistry';
import {
    formatPriorLocationSceneNote,
    formatSceneEnvironmentForImage,
    resolveAnchorRoomId
} from '@dnd/game-core/sceneImage/environmentContext';
import {
    formatCreatureHeadcountConstraint,
    formatRoomCreaturesForSceneImage,
    matchedNpcEntitiesForRoom,
    roomHasStructuredCreatures
} from '@dnd/game-core/sceneImage/roomCreatures';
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

export const FLUX_PROMPT_MAX = 2048;

function formatPcLine(sheet: CharacterSheet): string {
    const gender = sheet.gender?.trim();
    const genderPart = gender ? `${gender} ` : '';
    return `${sheet.name}: ${genderPart}${sheet.race} ${sheet.class}`;
}

/** Flux often invents extra adventurers; lock the headcount to present PCs only. */
function formatPartySizeConstraint(sheets: CharacterSheet[]): string | undefined {
    if (sheets.length === 0) return undefined;
    if (sheets.length === 1) {
        const name = sheets[0]!.name;
        return (
            `Exactly one player character in the scene (${name}); no other party members, companions, duplicate figures, or unnamed adventurers`
        );
    }
    const names = sheets.map((s) => s.name).join(', ');
    return (
        `Exactly ${sheets.length} player characters in the scene (${names}); do not add extra adventurers beyond those listed`
    );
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

function locationContextParts(game: GameRecord, anchorSlot: number): string[] {
    const parts: string[] = [];
    const roomId = resolveAnchorRoomId(game, anchorSlot);
    if (roomId) {
        const prior = formatPriorLocationSceneNote(game, roomId);
        if (prior) parts.push(prior);
    }
    const env = formatSceneEnvironmentForImage(game, anchorSlot);
    if (env) parts.push(env);
    const creatures = formatRoomCreaturesForSceneImage(game, anchorSlot);
    if (creatures) parts.push(creatures);
    const headcount = formatCreatureHeadcountConstraint(game, anchorSlot);
    if (headcount) parts.push(headcount);
    return parts;
}

function joinWithinMax(parts: string[], max: number): string {
    const kept: string[] = [];
    let len = 0;
    for (const part of parts) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        const extra = kept.length ? 2 : 0;
        if (len + extra + trimmed.length > max) break;
        kept.push(trimmed);
        len += extra + trimmed.length;
    }
    return kept.join('. ');
}

/** Trim trimmable segments first; fixed prefixes (style, environment, room memory) stay intact. */
export function fitSceneImagePrompt(fixed: string[], trimmable: string[], max = FLUX_PROMPT_MAX): string {
    const fixedJoined = joinWithinMax(fixed, max);
    let budget = max - (fixedJoined.length ? fixedJoined.length + 2 : 0);
    const trimmedParts: string[] = [];
    for (let i = trimmable.length - 1; i >= 0; i--) {
        const part = trimmable[i]!.trim();
        if (!part) continue;
        if (part.length + 2 <= budget) {
            trimmedParts.unshift(part);
            budget -= part.length + 2;
        } else if (budget > 40) {
            trimmedParts.unshift(part.slice(0, budget - 2));
            budget = 0;
            break;
        }
    }
    return joinWithinMax([...fixed, ...trimmedParts], max);
}

function buildReferencePrompt(
    game: GameRecord,
    anchorSlot: number,
    references: SceneImageReference[],
    dmPrompt: string,
    presentSheets: CharacterSheet[]
): string {
    const refLines = references.map((r, i) => formatReferenceLine(r, i));
    const partySize = formatPartySizeConstraint(presentSheets);
    const subjectPlacement =
        references.length > 1
            ? `Place the subjects from ${references.map((_, i) => `input_image_${i}`).join(' and ')} in the scene. `
            : references.length === 1
              ? 'Place only the subject from input_image_0 in the scene—no additional human adventurers. '
              : '';
    const namePlacement =
        presentSheets.length > 0
            ? `Present: ${presentSheets.map((s) => s.name).join(', ')}. `
            : '';
    const scene = dmPrompt.trim() || 'cinematic fantasy scene';
    const headcount = formatCreatureHeadcountConstraint(game, anchorSlot);
    const locationParts = locationContextParts(game, anchorSlot);
    const fixed = [
        REF_SCENE_STYLE,
        REF_BINDING_PREFIX,
        ...locationParts,
        ...(partySize ? [partySize] : []),
        refLines.join('. ')
    ];
    const sceneLead = headcount
        ? 'Scene composition only (creature counts in prose may be wrong—obey Enemy headcount above; poses lighting environment action—do not describe or change character outfits): '
        : 'Scene composition only (poses lighting environment action—do not describe or change character outfits): ';
    const composition = `${subjectPlacement}${namePlacement}${sceneLead}${scene}`;
    return fitSceneImagePrompt(fixed, [composition]);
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

    const anchorSlot = slots[0] ?? 0;
    const headcount = formatCreatureHeadcountConstraint(game, anchorSlot);

    if (references?.length) {
        return buildReferencePrompt(game, anchorSlot, references, dmPrompt, presentSheets);
    }

    const partySize = formatPartySizeConstraint(presentSheets);
    const fixed: string[] = [
        SCENE_IMAGE_STYLE,
        APPEARANCE_CONSISTENCY,
        ...locationContextParts(game, anchorSlot),
        ...(partySize ? [partySize] : [])
    ];
    const trimmable: string[] = [];

    const pcLines: string[] = presentSheets.map(formatPcLine);
    if (pcLines.length) {
        trimmable.push('Player characters: ' + pcLines.join('; '));
    }

    for (const sheet of presentSheets) {
        trimmable.push(`${sheet.name}: ${pcAppearanceForScene(game, sheet)}`);
    }

    const registry = game.dnd.visualRegistry;
    if (registry) {
        const presentPcIds = new Set(presentSheets.map((s) => pcVisualEntityId(s.ownerSlot)));
        const npcMatched = roomHasStructuredCreatures(game, anchorSlot)
            ? matchedNpcEntitiesForRoom(game, anchorSlot, presentPcIds)
            : Object.values(registry).filter(
                  (e) => !presentPcIds.has(e.id) && entityMatchesPrompt(e, dmPrompt)
              );
        npcMatched.sort((a, b) => (a.lastSeenAt ?? 0) - (b.lastSeenAt ?? 0));
        for (const entity of npcMatched) {
            trimmable.push(`${entity.label}: ${entity.appearance}`);
        }
    }

    const sceneText = dmPrompt.trim();
    if (sceneText) {
        if (headcount) {
            trimmable.push(
                'Scene composition (creature counts in prose may be wrong—obey Enemy headcount above): ' +
                    sceneText
            );
        } else {
            trimmable.push(sceneText);
        }
    }

    return fitSceneImagePrompt(fixed, trimmable);
}

const MODERATION_SOFTEN_RE =
    /\b(blood(?:y|ied|shed)?|gore|visceral|guts|entrails|decapitat\w*|dismember\w*|mutilat\w*|eviscerat\w*)\b/gi;

/** Strip terms that often trigger Workers AI moderation while keeping scene intent. */
export function softenSceneImagePrompt(prompt: string): string {
    return prompt.replace(MODERATION_SOFTEN_RE, 'injury').replace(/\s{2,}/g, ' ').trim();
}
