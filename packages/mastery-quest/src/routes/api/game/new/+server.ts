import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireVerifiedHost } from '#lib/server/auth/hostAuth.js';
import {
    createNewGameRecord,
    clampMaxStudents,
    clampExpirationDays,
    DEFAULT_EXPIRATION_DAYS,
    MIN_STUDENTS
} from '@mastery-quest/game-core/gameRecord';
import { saveGame } from '#lib/server/storage/GameStorage.js';
import { notifySessionWorker } from '#lib/server/notify.js';
import type { ClassroomVisibility, SubSkill, TeacherStyle } from '@mastery-quest/game-core/types';
import { DEFAULT_MASTERY_THRESHOLD } from '#lib/config/gameBranding.js';

function randomInviteToken(): string {
    return crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
}

export const POST: RequestHandler = async ({ request, platform, url }) => {
    const hostAuth = await requireVerifiedHost(request, platform);
    if (!hostAuth.ok) {
        return json({ error: hostAuth.error }, { status: hostAuth.status });
    }

    const body = (await request.json()) as {
        topic?: string;
        subSkills?: SubSkill[];
        hostName?: string;
        maxStudents?: number;
        visibility?: ClassroomVisibility;
        expirationDays?: number;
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

    const hostName = body.hostName?.trim() || 'Host';
    const maxStudents = clampMaxStudents(body.maxStudents ?? MIN_STUDENTS);
    const expirationDays = clampExpirationDays(body.expirationDays ?? DEFAULT_EXPIRATION_DAYS);
    const visibility: ClassroomVisibility = body.visibility === 'public' ? 'public' : 'private';

    const gameId = crypto.randomUUID();
    const claimId = body.claimId ?? crypto.randomUUID();
    const studentInviteToken = randomInviteToken();
    const observerInviteToken = randomInviteToken();
    const now = Date.now();

    const game = createNewGameRecord({
        gameId,
        hostUserId: hostAuth.user.id,
        hostName,
        hostClaimId: claimId,
        topic,
        subSkills,
        teacherStyle: body.teacherStyle ?? 'encouraging',
        masteryThreshold: body.masteryThreshold ?? DEFAULT_MASTERY_THRESHOLD,
        showPeerProgress: body.showPeerProgress ?? true,
        imageGenerationEnabled: body.imageGenerationEnabled ?? true,
        maxStudents,
        visibility,
        expirationDays,
        studentInviteToken,
        observerInviteToken,
        now
    });

    await saveGame(game, platform);

    await notifySessionWorker(platform, game.gameId, { type: 'gameUpdate', gameState: game });

    const origin = url.origin;
    return json({
        gameId,
        playerSlotIndex: 0,
        claimId,
        player: game.players[0],
        game,
        studentInviteUrl: `${origin}/join/${studentInviteToken}`,
        observerInviteUrl: `${origin}/join/${observerInviteToken}`,
        message: 'Classroom created'
    });
};
