import type { GameRecord, Player } from '../types';
import type { SceneImageSize } from '../sceneImage/config';
import { DEFAULT_SCENE_IMAGE_SIZE } from '../sceneImage/config';
import { DEFAULT_GAME_DIFFICULTY, type GameDifficulty } from '../game/difficulty';
import type { NarrativeVerbosity } from '../game/narrativeVerbosity';
import { createLobbyDndState } from './phases';
import { defaultScenarioId } from '../scenario/scenarios';

export interface SceneImageGameOptions {
    consistentSceneImages?: boolean;
    sceneImageSize?: SceneImageSize;
    difficulty?: GameDifficulty;
    narrativeModel?: string;
    narrativeVerbosity?: NarrativeVerbosity;
    nearLevelUpStart?: boolean;
}

export function emptyPlayer(slotIndex: number, color: string): Player {
    return { slotIndex, name: '', color, isAI: false };
}

export function createNewGameRecord(
    gameId: string,
    hostName: string,
    maxPlayers: number,
    playerColors: string[],
    scenarioId: string = defaultScenarioId,
    sceneImageOptions: SceneImageGameOptions = {}
): GameRecord {
    const now = Date.now();
    const players: Player[] = [];
    for (let i = 0; i < maxPlayers; i++) {
        const color = playerColors[i % playerColors.length] ?? playerColors[0]!;
        if (i === 0) {
            players.push({ slotIndex: 0, name: hostName.trim(), color, isAI: false });
        } else {
            players.push(emptyPlayer(i, color));
        }
    }

    return {
        gameId,
        status: 'PENDING',
        hostSlotIndex: 0,
        maxPlayers,
        players,
        dnd: createLobbyDndState(scenarioId, {
            consistentSceneImages: sceneImageOptions.consistentSceneImages === true,
            sceneImageSize: sceneImageOptions.sceneImageSize ?? DEFAULT_SCENE_IMAGE_SIZE,
            difficulty: sceneImageOptions.difficulty ?? DEFAULT_GAME_DIFFICULTY,
            narrativeModel: sceneImageOptions.narrativeModel,
            narrativeVerbosity: sceneImageOptions.narrativeVerbosity,
            nearLevelUpStart: sceneImageOptions.nearLevelUpStart === true
        }),
        createdAt: now,
        lastUpdateAt: now
    };
}
