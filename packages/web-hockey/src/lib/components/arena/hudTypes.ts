import type { Player } from '$lib/game/entities/gameTypes';
import type { ScoreToOption } from '$lib/game/constants/gameConstants';

/** Stable HUD props — updated only when scores/phase/elimination change. */
export interface HudScoreView {
    phase: string;
    scoreTo: ScoreToOption;
    players: Player[];
    scores: Record<number, number>;
    eliminated: number[];
}
