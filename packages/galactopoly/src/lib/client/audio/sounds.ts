/**
 * Sound definitions for Galactopoly
 * Board game themed synthesized sounds for space monopoly
 */

import type { SoundConfig } from 'multiplayer-framework/shared';
import { VOLUME_LEVELS } from 'multiplayer-framework/shared';

export const SOUNDS = {
    // Game events
    GAME_CREATED: 'created',
    GAME_STARTED: 'start',
    GAME_WON: 'victory',
    GAME_LOST: 'defeat',

    // Gameplay sounds
    DICE_ROLL: 'dice-roll',
    PIECE_MOVE: 'piece-move',
    TURN_START: 'turn-start',
    CARD_DRAW_RANDOM: 'card-draw-random',
    CARD_DRAW_SOCIAL: 'card-draw-social',
    PROPERTY_FOR_SALE: 'property-for-sale',
    PROPERTY_OWNED: 'property-owned',
    TAX: 'tax',
    SPACEPORT: 'spaceport',
    SET_COMPLETED: 'set-completed',

    // UI sounds
    CLICK: 'click',
    HOVER: 'hover',
    ERROR: 'error',

    // Time warnings
    ALMOST_OUT_OF_TIME: 'almost out of time',
    OUT_OF_TIME: 'out of time'
} as const;

export type SoundType = typeof SOUNDS[keyof typeof SOUNDS];

// Volume levels
const UI_VOLUME = VOLUME_LEVELS.UI;
const EFFECT_VOLUME = VOLUME_LEVELS.EFFECT;
const VICTORY_VOLUME = VOLUME_LEVELS.VICTORY;

// Default envelope timing for quick sounds
const QUICK_LENGTH = 0.08;

/**
 * Sound configurations for all game sounds
 * Board game themed: dice rattles, piece clicks, card flips, transaction sounds
 */
export const SOUND_CONFIGS: Partial<Record<SoundType, SoundConfig>> = {
    // UI Sounds - subtle clicks
    [SOUNDS.CLICK]: {
        type: 'note',
        frequencies: [{ t: 0, p: 440, d: 0.5 }],  // A4 - clean click
        volume: UI_VOLUME,
        length: QUICK_LENGTH
    },
    [SOUNDS.HOVER]: {
        type: 'note',
        frequencies: [{ t: 0, p: 880, d: 0.3 }],  // A5 - light hover
        volume: UI_VOLUME * 0.5,
        length: 0.03
    },
    [SOUNDS.ERROR]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 220, d: 2 },      // A3 - low warning
            { t: 0.1, p: 185, d: 2 }     // F#3 - dissonant
        ],
        volume: EFFECT_VOLUME,
        length: 0.25
    },

    // Game Events
    [SOUNDS.GAME_CREATED]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 1 },      // C5 - welcoming
            { t: 0.08, p: 659, d: 1.5 }, // E5
            { t: 0.16, p: 784, d: 2 }    // G5 - ascending arpeggio
        ],
        volume: EFFECT_VOLUME,
        length: 0.4
    },
    [SOUNDS.GAME_STARTED]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 392, d: 1 },      // G4 - start
            { t: 0.1, p: 523, d: 1 },    // C5
            { t: 0.2, p: 659, d: 1 },    // E5
            { t: 0.3, p: 784, d: 2 }     // G5 - ascending fanfare
        ],
        volume: EFFECT_VOLUME,
        length: 0.5
    },
    [SOUNDS.GAME_WON]: {
        type: 'note',
        frequencies: [
            // C major chord
            { t: 0, p: 523, d: 2 },      // C5
            { t: 0, p: 659, d: 2 },      // E5
            { t: 0, p: 784, d: 3 },      // G5
            // F major chord
            { t: 0.25, p: 523, d: 2 },   // C5
            { t: 0.25, p: 698, d: 2 },   // F5
            { t: 0.25, p: 880, d: 3 }    // A5 - victory swell
        ],
        volume: VICTORY_VOLUME,
        length: 0.6
    },
    [SOUNDS.GAME_LOST]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 392, d: 3 },      // G4 - descending
            { t: 0.2, p: 311, d: 2 },    // Eb4 - minor feel
            { t: 0.4, p: 262, d: 1 }     // C4 - defeat
        ],
        volume: VICTORY_VOLUME,
        length: 0.6
    },

    // Gameplay Sounds
    [SOUNDS.DICE_ROLL]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 294, d: 0.8 },    // D4 - dice rattle
            { t: 0.05, p: 330, d: 0.8 }, // E4
            { t: 0.1, p: 294, d: 0.8 },  // D4
            { t: 0.15, p: 330, d: 1 }    // E4 - quick rattle pattern
        ],
        volume: EFFECT_VOLUME * 0.8,
        length: 0.25
    },
    [SOUNDS.PIECE_MOVE]: {
        type: 'note',
        frequencies: [{ t: 0, p: 330, d: 0.6 }],  // E4 - quick click
        volume: EFFECT_VOLUME * 0.5,
        length: 0.05
    },
    [SOUNDS.TURN_START]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 1.2 },    // C5 - turn chime
            { t: 0.1, p: 659, d: 1.5 }   // E5 - ascending
        ],
        volume: EFFECT_VOLUME * 0.7,
        length: 0.3
    },
    [SOUNDS.CARD_DRAW_RANDOM]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 440, d: 0.8 },    // A4 - card flip
            { t: 0.08, p: 554, d: 1 }    // C#5 - flip sound
        ],
        volume: EFFECT_VOLUME * 0.8,
        length: 0.2
    },
    [SOUNDS.CARD_DRAW_SOCIAL]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 0.8 },    // C5 - card flip
            { t: 0.08, p: 659, d: 1 }     // E5 - flip sound
        ],
        volume: EFFECT_VOLUME * 0.8,
        length: 0.2
    },
    [SOUNDS.PROPERTY_FOR_SALE]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 523, d: 1 },      // C5 - opportunity
            { t: 0.1, p: 659, d: 1.5 },   // E5
            { t: 0.2, p: 784, d: 2 }      // G5 - positive chime
        ],
        volume: EFFECT_VOLUME * 0.9,
        length: 0.4
    },
    [SOUNDS.PROPERTY_OWNED]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 392, d: 1.2 },    // G4 - transaction
            { t: 0.1, p: 440, d: 1.5 }    // A4 - neutral tone
        ],
        volume: EFFECT_VOLUME * 0.7,
        length: 0.3
    },
    [SOUNDS.TAX]: {
        type: 'sliding',
        startFreq: 220,
        endFreq: 165,
        volume: EFFECT_VOLUME * 0.8,
        length: 0.3
    },
    [SOUNDS.SPACEPORT]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 659, d: 1 },      // E5 - spaceport chime
            { t: 0.08, p: 784, d: 1.2 },  // G5
            { t: 0.16, p: 988, d: 1.5 }   // B5 - distinctive spaceport sound
        ],
        volume: EFFECT_VOLUME * 0.9,
        length: 0.4
    },
    [SOUNDS.SET_COMPLETED]: {
        type: 'note',
        frequencies: [
            // C major chord
            { t: 0, p: 523, d: 1.5 },      // C5
            { t: 0, p: 659, d: 1.5 },      // E5
            { t: 0, p: 784, d: 2 },        // G5
            // F major chord
            { t: 0.2, p: 523, d: 1.5 },    // C5
            { t: 0.2, p: 698, d: 1.5 },    // F5
            { t: 0.2, p: 880, d: 2 }       // A5 - victory fanfare
        ],
        volume: VICTORY_VOLUME,
        length: 0.5
    },

    // Time Warnings
    [SOUNDS.ALMOST_OUT_OF_TIME]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 492, d: 1 }, // B
            { t: 0.1, p: 349, d: 1 } // F
        ],
        volume: EFFECT_VOLUME,
        length: 0.25
    },
    [SOUNDS.OUT_OF_TIME]: {
        type: 'note',
        frequencies: [
            { t: 0, p: 452, d: 2 },
            { t: 0.1, p: 339, d: 2 },
            { t: 0.2, p: 452, d: 2 },
            { t: 0.3, p: 309, d: 2 }
        ],
        volume: EFFECT_VOLUME,
        length: 0.5
    }
};

/**
 * Icon mapping for sound test modal
 */
export const SOUND_ICONS: Record<string, string> = {
    GAME_CREATED: '🎮',
    GAME_STARTED: '🚀',
    GAME_WON: '🏆',
    GAME_LOST: '💀',
    DICE_ROLL: '🎲',
    PIECE_MOVE: '👣',
    TURN_START: '🔄',
    CARD_DRAW_RANDOM: '🎴',
    CARD_DRAW_SOCIAL: '📋',
    PROPERTY_FOR_SALE: '💰',
    PROPERTY_OWNED: '🏠',
    TAX: '💸',
    SPACEPORT: '🚀',
    SET_COMPLETED: '⭐',
    CLICK: '👆',
    HOVER: '🔘',
    ERROR: '❌',
    ALMOST_OUT_OF_TIME: '⏱️',
    OUT_OF_TIME: '⏰'
};

