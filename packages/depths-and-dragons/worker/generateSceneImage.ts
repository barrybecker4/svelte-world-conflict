import type { GameRecord } from '../src/lib/game/types';
import {
    normalizeSceneImageSize,
    sceneImageDimensions
} from '../src/lib/game/sceneImageConfig';
import { setPendingSceneImage } from '../src/lib/game/sceneImageState';
import { createImageProvider } from './image/index';
import { sceneImageSeed } from './image/sceneImageSeed';
import { collectSceneReferences } from './image/sceneImageReferences';
import { ensureEntityReferenceImages } from './image/entityReferenceImage';
import { buildSceneImagePrompt, softenSceneImagePrompt } from './buildSceneImagePrompt';
import {
    recordLocationSceneNote,
    resolveAnchorRoomId
} from '../src/lib/game/map/sceneImageEnvironmentContext';
import { presentSlotsForThread } from './prompts';
import { saveGameWithRetry } from './gameStateClient';
import { notifyMultiplayerGameUpdate } from './notifyMultiplayer';
import { isWorkersAiModerationFlagged } from './llm/workersAiErrors';
import { dndLog, dndWarn, dndError } from './dndLog';
import type { DmTurnHost } from './dmTurn/types';

export async function generateSceneImage(
    host: DmTurnHost,
    gameId: string,
    threadId: string,
    prompt: string,
    game: GameRecord
): Promise<void> {
    if (!host.env.SCENE_IMAGES) {
        const message =
            'Scene images are not configured (SCENE_IMAGES R2 bucket missing on session worker)';
        dndError(gameId, 'scene_image_not_configured', message);
        host.broadcastToThread(gameId, threadId, { type: 'sceneImageError', message });
        return;
    }
    if (!host.env.SESSION_PUBLIC_URL?.trim()) {
        const message =
            'Scene images require SESSION_PUBLIC_URL on the session worker (public base URL for image links)';
        dndError(gameId, 'scene_image_no_public_url', message);
        host.broadcastToThread(gameId, threadId, { type: 'sceneImageError', message });
        return;
    }

    try {
        const presentSlots = presentSlotsForThread(game, threadId);
        const useConsistent = game.dnd.consistentSceneImages === true;
        const size = normalizeSceneImageSize(game.dnd.sceneImageSize);
        const { width, height } = sceneImageDimensions(size);

        let references: Awaited<ReturnType<typeof collectSceneReferences>> = [];
        const images = createImageProvider(host.env);
        if (useConsistent) {
            if (!host.env.PAGES_APP_URL?.trim()) {
                throw new Error(
                    'Consistent scene images require PAGES_APP_URL on the session worker (Pages app origin for PC portraits)'
                );
            }

            const refsChanged = await ensureEntityReferenceImages(
                host.env,
                gameId,
                game,
                prompt,
                presentSlots,
                images
            );
            if (refsChanged) {
                try {
                    await saveGameWithRetry(host.env, game);
                    host.rememberGame(game);
                } catch (e) {
                    dndWarn(gameId, 'entity_ref_save_failed', {
                        error: e instanceof Error ? e.message : String(e),
                        threadId
                    });
                }
            }

            references = await collectSceneReferences(host.env, gameId, game, prompt, presentSlots);
            if (references.length === 0) {
                throw new Error(
                    'Consistent scene images could not load any portrait references. Restart the session worker after code changes (npm run dev:depths-session). Portraits load from bundled static/characters or PAGES_APP_URL (http://127.0.0.1:5177 in local wrangler.toml).'
                );
            }
        }

        const anchorSlot = presentSlots[0] ?? 0;
        const roomId = resolveAnchorRoomId(game, anchorSlot);
        const finalPrompt = buildSceneImagePrompt(game, prompt, presentSlots, references);
        const generateOpts = {
            seed: sceneImageSeed(gameId, presentSlots, roomId),
            useConsistentImages: useConsistent,
            width,
            height,
            references: references.map((r) => ({ label: r.label, blob: r.blob }))
        };
        dndLog(gameId, 'scene_image_prompt', {
            dmPromptChars: prompt.length,
            finalPromptChars: finalPrompt.length,
            threadId,
            consistentSceneImages: useConsistent,
            sceneImageSize: size,
            referenceCount: references.length,
            references: references.map((r) => ({
                label: r.label,
                source: r.source,
                entityId: r.entityId
            }))
        });
        let url: string | null = null;
        let usedModerationFallback = false;
        try {
            url = await images.generate(finalPrompt, gameId, generateOpts);
        } catch (firstError) {
            if (useConsistent && references.length > 0 && isWorkersAiModerationFlagged(firstError)) {
                dndWarn(gameId, 'scene_image_moderation_retry', {
                    threadId,
                    referenceCount: references.length
                });
                const softenedPrompt = softenSceneImagePrompt(
                    buildSceneImagePrompt(game, prompt, presentSlots, references)
                );
                try {
                    url = await images.generate(softenedPrompt, gameId, generateOpts);
                } catch (secondError) {
                    if (!isWorkersAiModerationFlagged(secondError)) {
                        throw secondError;
                    }
                    dndWarn(gameId, 'scene_image_moderation_schnell_fallback', { threadId });
                    url = await images.generate(
                        softenSceneImagePrompt(buildSceneImagePrompt(game, prompt, presentSlots)),
                        gameId,
                        {
                            seed: generateOpts.seed,
                            useConsistentImages: false,
                            width,
                            height
                        }
                    );
                    usedModerationFallback = true;
                }
            } else {
                throw firstError;
            }
        }
        if (!url) {
            throw new Error('Image generation returned no URL');
        }
        if (usedModerationFallback) {
            dndWarn(gameId, 'scene_image_consistency_broken', { threadId });
            host.broadcastToThread(
                gameId,
                threadId,
                {
                    type: 'sessionWorkerWarning',
                    message:
                        'Scene image moderation fallback used; character consistency may differ for this beat.'
                },
                game
            );
        }
        recordLocationSceneNote(game, anchorSlot, prompt);
        setPendingSceneImage(game.dnd, threadId, { prompt, status: 'ready', url });
        try {
            await saveGameWithRetry(host.env, game);
            host.rememberGame(game);
            host.broadcastGameUpdate(gameId, game, {
                type: 'gameUpdate',
                gameState: game,
                timestamp: Date.now()
            });
            void notifyMultiplayerGameUpdate(host.env, game);
        } catch (e) {
            dndWarn(gameId, 'scene_image_save_failed', {
                error: e instanceof Error ? e.message : String(e),
                threadId
            });
        }
        host.broadcastToThread(gameId, threadId, { type: 'sceneImage', url, prompt, threadId }, game);
        dndLog(gameId, 'scene_image_done', { url, threadId });
    } catch (e) {
        const message = e instanceof Error ? e.message : 'Scene image generation failed';
        dndError(gameId, 'scene_image_failed', message);
        setPendingSceneImage(game.dnd, threadId, { prompt, status: 'failed' });
        host.broadcastToThread(gameId, threadId, { type: 'sceneImageError', message, threadId }, game);
    }
}
