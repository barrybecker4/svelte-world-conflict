// Main simulation engine - runs the game loop

import type { GameState, PlayerRecord } from '../types';
import { TimeControlImpl } from '../TimeControl';
import { updateMarketPrices } from '../MarketUpdater';
import { updateMacroEconomy, updateGlobalAIPopulation } from '../macro/macroEconomy';
import { advanceGlobalTech } from '../techTree/techTree';
import { processBlackSwanEvents } from '../events/EventProcessor';
import { BLACK_SWAN_EVENTS } from '../events/eventCatalog';
import { getDayOfYear } from '../utils/dateUtils';
import { updateCompany, processWeeklyUpdates, processYearlyUpdates } from './CompanyUpdater';
import { recordMacroHistory, updateAssetPricesInHistory } from './macroHistoryRecorder';

export class SimulationEngine {
    private state: GameState;
    private lastTickTime: number = 0;
    private isRunning: boolean = false;
    private tickInterval: number | null = null;
    private onStateUpdate?: (state: GameState) => void;
    private playerRecords?: Map<string, PlayerRecord>; // Map company founderId to player record

    constructor(
        state: GameState,
        onStateUpdate?: (state: GameState) => void,
        playerRecords?: Map<string, PlayerRecord>
    ) {
        this.state = state;
        this.lastTickTime = Date.now();
        this.onStateUpdate = onStateUpdate;
        this.playerRecords = playerRecords;

        // Initialize events list if empty
        if (this.state.events.length === 0) {
            this.state.events = BLACK_SWAN_EVENTS;
        }
    }

    /**
     * Start the simulation loop
     */
    start(): void {
        if (this.isRunning) return;
        this.isRunning = true;
        this.lastTickTime = Date.now();
        this.tick();
    }

    /**
     * Stop the simulation loop
     */
    stop(): void {
        this.isRunning = false;
        if (this.tickInterval !== null) {
            clearInterval(this.tickInterval);
            this.tickInterval = null;
        }
    }

    /**
     * Main tick loop - called every frame
     */
    private tick(): void {
        if (!this.isRunning) return;

        const now = Date.now();
        const elapsedSeconds = (now - this.lastTickTime) / 1000;
        this.lastTickTime = now;

        // Calculate how many game days to process
        const daysToProcess = this.state.timeControl.getDaysToProcess(elapsedSeconds);

        // Process each day
        let daysProcessed = 0;
        for (let i = 0; i < Math.floor(daysToProcess); i++) {
            this.processDayTick();
            daysProcessed++;
        }

        // Notify state update if any days were processed
        if (daysProcessed > 0 && this.onStateUpdate) {
            this.onStateUpdate(this.state);
        }

        // Schedule next tick (aim for ~60fps)
        this.tickInterval = setTimeout(() => this.tick(), 16) as unknown as number;
    }

    /**
     * Process a single game day
     */
    private processDayTick(): void {
        // 1. Process black swan events
        const newEvents = processBlackSwanEvents(this.state);
        if (newEvents.length > 0) {
            // Events triggered - could notify players here
        }

        // 2. Update macro economy
        updateMacroEconomy(this.state.macro, this.state);
        recordMacroHistory(this.state.macro, this.state.macroHistory, this.state.currentDate);

        // 3. Update market prices
        updateMarketPrices(this.state.macro, this.state.currentDate);
        updateAssetPricesInHistory(this.state.macro, this.state.macroHistory);

        // 4. Advance global tech
        advanceGlobalTech(this.state.macro, this.state.currentDate);

        // 5. Update global AI population
        const gameYear = this.state.currentDate.getFullYear();
        updateGlobalAIPopulation(this.state.macro, gameYear);

        // 6. Update each company
        for (const company of this.state.companies.values()) {
            if (company.status === 'active') {
                updateCompany(company, this.state.macro, this.state.currentDate, this.state.companies);
            }
        }

        // 7. Check for weekly boundary
        const dayOfWeek = this.state.currentDate.getDay();
        if (dayOfWeek === 0) { // Sunday = start of week
            processWeeklyUpdates(this.state, this.playerRecords);
        }

        // 8. Check for yearly boundary
        const dayOfYear = getDayOfYear(this.state.currentDate);
        if (dayOfYear === 1) {
            processYearlyUpdates(this.state);
        }

        // 9. Advance date
        this.state.currentDate = new Date(this.state.currentDate);
        this.state.currentDate.setDate(this.state.currentDate.getDate() + 1);
        this.state.tickCount++;
    }



    /**
     * Get current game state
     */
    getState(): GameState {
        return this.state;
    }
}
