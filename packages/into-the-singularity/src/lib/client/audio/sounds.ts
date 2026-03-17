export const SOUNDS = {
    // UI sounds
    CLICK: 'click',
    HOVER: 'hover',
    ERROR: 'error',

    // Game events - popups and alerts
    BLACK_SWAN_ALARM: 'black-swan-alarm',
    BLACK_SWAN_EXPLOSION: 'black-swan-explosion',
    BLACK_SWAN_ALARM_BELL: 'black-swan-alarm-bell',
    DEAL_POPUP: 'deal-popup',
    POLICY_VOTE: 'policy-vote',
    POLICY_RESULT: 'policy-result',
    TIME_TICK: 'time-tick',
    MILESTONE_UNLOCKED: 'milestone-unlocked',
    PATENT_ISSUED: 'patent-issued',
    MARKET_SPIKE: 'market-spike',

    // Optional game lifecycle (can wire later)
    GAME_CREATED: 'created',
    GAME_STARTED: 'start',
    GAME_WON: 'victory',
    GAME_LOST: 'defeat',
    GAME_ENDED: 'game ended'
} as const;

export type SoundType = (typeof SOUNDS)[keyof typeof SOUNDS];

export const SOUND_ICONS: Record<string, string> = {
    CLICK: 'click',
    HOVER: 'hover',
    ERROR: 'error',
    BLACK_SWAN_ALARM: 'alarm',
    BLACK_SWAN_EXPLOSION: 'explosion',
    BLACK_SWAN_ALARM_BELL: 'alarm-bell',
    DEAL_POPUP: 'deal',
    POLICY_VOTE: 'policy',
    POLICY_RESULT: 'policy-result',
    TIME_TICK: 'tick',
    MILESTONE_UNLOCKED: 'milestone',
    PATENT_ISSUED: 'patent',
    MARKET_SPIKE: 'market-spike',
    GAME_CREATED: 'created',
    GAME_STARTED: 'start',
    GAME_WON: 'victory',
    GAME_LOST: 'defeat',
    GAME_ENDED: 'game ended'
};
