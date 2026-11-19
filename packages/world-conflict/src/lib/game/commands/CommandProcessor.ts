import { Command } from './Command';
import type { GameState } from '#lib/game/state/GameState.js';

export interface CommandResult {
    success: boolean;
    error?: string;
    newState?: GameState;
    attackSequence?: unknown[];
}

export class CommandProcessor {
    public isSimulation: boolean = false;

    process(command: Command): CommandResult {
        try {
            const validation = command.validate();
            if (!validation.valid) {
                return {
                    success: false,
                    error: validation.errors.join(', ')
                };
            }

            command.isSimulation = this.isSimulation;

            const newState = command.execute();

            const attackSequence = command.attackSequence;

            return {
                success: true,
                newState,
                attackSequence: attackSequence || undefined
            };
        } catch (error) {
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error'
            };
        }
    }
}
