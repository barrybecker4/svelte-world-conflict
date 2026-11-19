import type { Player } from '#lib/game/entities/gameTypes.js';
import type { ScoreToOption } from '#lib/game/constants/gameConstants.js';

/** Stable HUD props — updated only when scores/phase/elimination change. */
export interface HudScoreView {
    phase: string;
    scoreTo: ScoreToOption;
    players: Player[];
    scores: Record<number, number>;
    eliminated: number[];
}
