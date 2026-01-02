/**
 * Galactopoly Game Constants
 */

export const GALACTOPOLY_CONSTANTS = {
    // Player limits
    MIN_PLAYERS: 2,
    MAX_PLAYERS: 6,

    // Starting credits
    STARTING_CREDITS: 1500,

    // Board
    BOARD_SIZE: 40, // Total spaces on board
    PROPERTY_COUNT: 28, // Number of properties (planets)
    SPACEPORT_COUNT: 4, // Number of spaceports
    UTILITY_COUNT: 2, // Number of utilities

    // Jail
    JAIL_POSITION: 0, // Interstellar Prison position (bottom left corner)
    JAIL_FINE: 50, // Cost to get out of jail
    MAX_JAIL_TURNS: 3, // Max turns before forced payment

    // Building limits
    MAX_COLONIES: 4, // Max colonies before building city
    COLONIES_PER_PROPERTY: 4, // Colonies needed before city

    // Mortgage
    MORTGAGE_INTEREST: 0.1, // 10% interest to unmortgage

    // Hyperwarp (Go)
    DEFAULT_HYPERWARP_AMOUNT: 200, // Default passing Go amount

    // Lottery
    DEFAULT_LOTTERY_PAYOUT: 500, // Default lottery payout

    // Game settings defaults
    DEFAULT_PLANETS_COST_MULTIPLE: 1.0,
    DEFAULT_FIXED_LOTTERY_PAYOUT: 500,
    DEFAULT_LOTTERY_INCLUDES_FEES: false,
    DEFAULT_HYPERWARP_PASSING_AMOUNT: 200,

    // Settings ranges
    PLANETS_COST_MULTIPLE_MIN: 0.5,
    PLANETS_COST_MULTIPLE_MAX: 3.0,
    PLANETS_COST_MULTIPLE_STEP: 0.5,
    FIXED_LOTTERY_PAYOUT_MIN: 0,
    FIXED_LOTTERY_PAYOUT_MAX: 1000,
    HYPERWARP_PASSING_AMOUNT_MIN: 100,
    HYPERWARP_PASSING_AMOUNT_MAX: 300,

    // Turn mechanics
    BANNER_TIME: 2000, // Turn banner display time
    DICE_SIDES: 6,
    DICE_COUNT: 2,

    // AI
    AI_THINK_TIME: 100,
    MAX_AI_TURNS: 50,

    // UI
    SIDE_PANEL_WIDTH: 300,
    PLAYER_NAME_MAX_WIDTH: 130,

    // Animation timing
    MOVE_ANIMATION_MS: 500,
    CREDIT_CHANGE_ANIMATION_MS: 2000,

    // Timeout for stale open games (30 minutes) - games not joined within this time are removed
    STALE_GAME_TIMEOUT_MS: 30 * 60 * 1000, // 30 minutes

    // Negative credits timer - time before auto-bankruptcy (2 minutes)
    NEGATIVE_CREDITS_TIMEOUT_MS: 120000, // 2 minutes
};

