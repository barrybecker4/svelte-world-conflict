/**
 * AI Personality class for World Conflict
 * Defines how AI players behave in the game
 */
import { TEMPLE_UPGRADES } from '#lib/game/constants/templeUpgradeDefinitions.js';
import { getAiLevelByValue, type AiLevel } from './aiPersonalities';
import type { RandomNumberGenerator } from 'multiplayer-framework/shared';

export interface AiPersonalityData {
    name: string;
    soldierEagerness: number;
    upgradePreference: number[];
    /** AiLevel config, or numeric value when deserializing from JSON */
    level: AiLevel | number;
}

export class AiPersonality {
    public readonly name: string;
    public readonly soldierEagerness: number; // 0.0 to 1.0 - how eagerly AI buys soldiers
    public readonly upgradePreference: number[]; // Array of upgrade indices in order of preference
    public readonly level: AiLevel; // Difficulty level

    constructor(data: AiPersonalityData) {
        this.name = data.name;
        this.soldierEagerness = Math.max(0, Math.min(1, data.soldierEagerness));
        this.upgradePreference = [...data.upgradePreference];
        this.level = typeof data.level === 'number' ? getAiLevelByValue(data.level) : data.level;
    }

    /**
     * Get the AI's preferred upgrade at the given preference index
     */
    getPreferredUpgrade(preferenceIndex: number): number {
        if (preferenceIndex < 0 || preferenceIndex >= this.upgradePreference.length) {
            return 2; // Default fallback to WATER (index 2)
        }
        return this.upgradePreference[preferenceIndex];
    }

    /**
     * Get all preferred upgrades in order
     */
    getAllPreferredUpgrades(): number[] {
        return [...this.upgradePreference];
    }

    /**
     * Check if this AI prefers a specific upgrade type
     */
    prefersUpgrade(upgradeIndex: number): boolean {
        return this.upgradePreference.includes(upgradeIndex);
    }

    /**
     * Get the priority rank of an upgrade (0 = highest priority)
     */
    getUpgradePriority(upgradeIndex: number): number {
        const index = this.upgradePreference.indexOf(upgradeIndex);
        return index === -1 ? 999 : index; // 999 = not preferred
    }

    /**
     * Determine if AI should buy soldiers based on current faith and eagerness
     */
    shouldBuySoldiers(currentFaith: number, soldierCost: number, rng: RandomNumberGenerator): boolean {
        if (currentFaith < soldierCost) return false;

        // Higher eagerness = more likely to buy soldiers
        // Also consider if we have enough faith for multiple purchases
        const canAffordMultiple = currentFaith >= soldierCost * 2;
        const baseChance = this.soldierEagerness;
        const extraChance = canAffordMultiple ? 0.2 : 0;

        return rng.chance(baseChance + extraChance);
    }

    /**
     * Calculate aggression factor for combat decisions
     */
    getAggressionFactor(): number {
        return this.level.aggressionFactor;
    }

    /**
     * Calculate patience factor for strategic decisions
     */
    getPatienceFactor(): number {
        return this.level.patienceFactor;
    }

    /**
     * Get difficulty description
     */
    getDifficultyDescription(): string {
        return this.level.difficulty;
    }

    /**
     * Get personality description
     */
    getDescription(): string {
        const diff = this.getDifficultyDescription();
        const style =
            this.soldierEagerness > 0.7 ? 'Aggressive' : this.soldierEagerness < 0.4 ? 'Defensive' : 'Balanced';
        return `${diff} - ${style}`;
    }

    /**
     * Create a copy of this personality
     */
    copy(): AiPersonality {
        return new AiPersonality({
            name: this.name,
            soldierEagerness: this.soldierEagerness,
            upgradePreference: [...this.upgradePreference],
            level: this.level
        });
    }

    /**
     * Serialize to plain object (level stored as numeric value for JSON)
     */
    toJSON(): Omit<AiPersonalityData, 'level'> & { level: number } {
        return {
            name: this.name,
            soldierEagerness: this.soldierEagerness,
            upgradePreference: [...this.upgradePreference],
            level: this.level.value
        };
    }

    /**
     * Create from plain object
     */
    static fromJSON(data: AiPersonalityData): AiPersonality {
        return new AiPersonality(data);
    }

    /**
     * Check if two personalities are equal
     */
    equals(other: AiPersonality): boolean {
        return (
            this.name === other.name &&
            this.level === other.level &&
            this.soldierEagerness === other.soldierEagerness &&
            JSON.stringify(this.upgradePreference) === JSON.stringify(other.upgradePreference)
        );
    }
}
