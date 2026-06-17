import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireVerifiedHost } from '$lib/server/auth/hostAuth';
import {
    createNewGameRecord,
    assignSlotClaim,
    activateGame,
    isLobbyReadyToStart
} from '@mastery-quest/game-core/gameRecord';
import { saveGame } from '$lib/server/storage/GameStorage';
import { notifySessionWorker } from '$lib/server/notify';
import type { PlayerRole, SubSkill, TeacherStyle } from '@mastery-quest/game-core/types';
import { CURATED_TOPICS } from '@mastery-quest/game-core/topics';
import {
    MAX_STUDENTS,
    MIN_STUDENTS,
    MAX_OBSERVERS,
    DEFAULT_MASTERY_THRESHOLD
} from '$lib/config/gameBranding';

export const POST: RequestHandler = async ({ request, platform }) => {
    const hostAuth = await requireVerifiedHost(request, platform);
    if (!hostAuth.ok) {
        return json({ error: hostAuth.error }, { status: hostAuth.status });
    }

    const body = (await request.json()) as {
        topic?: string;
        subSkills?: SubSkill[];
        players?: Array<{ name: string; role: PlayerRole }>;
        maxStudents?: number;
        maxObservers?: number;
        teacherStyle?: TeacherStyle;
        masteryThreshold?: number;
        showPeerProgress?: boolean;
        imageGenerationEnabled?: boolean;
        claimId?: string;
    };

    const topic = body.topic?.trim();
    if (!topic) return json({ error: 'topic required' }, { status: 400 });

    const subSkills = body.subSkills;
    if (!subSkills || subSkills.length < 1) {
        return json({ error: 'subSkills required' }, { status: 400 });
    }

    const players = body.players ?? [];
    if (players.length < 1) return json({ error: 'At least one player required' }, { status: 400 });

    const maxStudents = Math.max(MIN_STUDENTS, Math.min(MAX_STUDENTS, body.maxStudents ?? MIN_STUDENTS));
    const maxObservers = Math.max(0, Math.min(MAX_OBSERVERS, body.maxObservers ?? 0));

    const gameId = crypto.randomUUID();
    const claimId = body.claimId ?? crypto.randomUUID();
    const now = Date.now();

    const game = createNewGameRecord({
        gameId,
        hostUserId: hostAuth.user.id,
        topic,
        subSkills,
        teacherStyle: body.teacherStyle ?? 'encouraging',
        masteryThreshold: body.masteryThreshold ?? DEFAULT_MASTERY_THRESHOLD,
        showPeerProgress: body.showPeerProgress ?? true,
        imageGenerationEnabled: body.imageGenerationEnabled ?? true,
        players,
        maxStudents,
        maxObservers,
        now
    });

    assignSlotClaim(game, 0, claimId);

    if (isLobbyReadyToStart(game)) {
        activateGame(game);
    }

    await saveGame(game, platform);

    if (game.status === 'ACTIVE') {
        void notifySessionWorker(platform, game.gameId, { type: 'gameStarted', gameState: game });
    } else {
        void notifySessionWorker(platform, game.gameId, { type: 'lobbyUpdate', gameState: game });
    }

    return json({
        gameId,
        playerSlotIndex: 0,
        claimId,
        player: game.players[0],
        game,
        message: 'Game created'
    });
};
