<script lang="ts">
    import type { AiDifficulty } from '#lib/game/types.js';
    import { seatRoleLabel } from '#lib/game/playerSlots.js';
    import type { LocalSeat, SeatKind } from './gameConfigurationSeats.js';

    interface Props {
        index: number;
        seat: LocalSeat;
        masterSlotIndex: number;
        isCreator: boolean;
        playerName?: string;
        onPlayerNameChange?: (name: string) => void;
        onSetKind: (index: number, kind: SeatKind) => void;
        onSetDiff: (index: number, difficulty: AiDifficulty) => void;
        onMakeMaster: (index: number) => void;
    }

    let {
        index,
        seat,
        masterSlotIndex,
        isCreator,
        playerName = '',
        onPlayerNameChange,
        onSetKind,
        onSetDiff,
        onMakeMaster
    }: Props = $props();

    const isMaster = $derived(masterSlotIndex === index);
    const roleLabel = $derived(seatRoleLabel(index, masterSlotIndex));
    const guesserNumber = $derived(
        index < masterSlotIndex ? index + 1 : index
    );
    const crownAria = $derived(`Make ${roleLabel} the Master`);
</script>

<div class="seat" class:master={isMaster} data-testid={`seat-card-${index}`}>
    <div class="badge" class:crown={isMaster} aria-hidden="true">
        {#if isMaster}
            <svg class="crown-icon" viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                <path
                    d="M3 17h18v2H3v-2Zm1.5-3L3 7l5 3 4-6 4 6 5-3-1.5 7h-15Z"
                />
            </svg>
        {:else}
            {guesserNumber}
        {/if}
    </div>

    <div class="body">
        <div class="role">{roleLabel}</div>

        {#if isCreator}
            <div class="you-row" data-testid="creator-name">
                <input
                    class="name-input"
                    type="text"
                    value={playerName}
                    aria-label="Your name"
                    maxlength={40}
                    oninput={e => onPlayerNameChange?.((e.currentTarget as HTMLInputElement).value)}
                />
                <span class="pencil" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                        <path
                            d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25ZM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83Z"
                        />
                    </svg>
                </span>
                <span class="you-chip">You</span>
            </div>
        {:else}
            <div class="controls">
                {#if seat.kind === 'ai'}
                    <select
                        class="diff"
                        value={seat.difficulty}
                        aria-label={`${roleLabel}: AI difficulty`}
                        onchange={e =>
                            onSetDiff(
                                index,
                                (e.currentTarget as HTMLSelectElement).value as AiDifficulty
                            )}
                    >
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                    </select>
                {/if}

                <div
                    class="segment"
                    role="group"
                    aria-label={`${roleLabel}: seat type`}
                    data-testid={`seat-kind-${index}`}
                >
                    <button
                        type="button"
                        class="seg-btn"
                        aria-pressed={seat.kind === 'open'}
                        onclick={() => onSetKind(index, 'open')}
                    >
                        Open
                    </button>
                    <button
                        type="button"
                        class="seg-btn"
                        aria-pressed={seat.kind === 'ai'}
                        onclick={() => onSetKind(index, 'ai')}
                    >
                        AI
                    </button>
                </div>
            </div>
        {/if}
    </div>

    {#if !isMaster}
        <button
            type="button"
            class="make-master"
            title={crownAria}
            aria-label={crownAria}
            data-testid={`make-master-${index}`}
            onclick={() => onMakeMaster(index)}
        >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                <path d="M3 17h18v2H3v-2Zm1.5-3L3 7l5 3 4-6 4 6 5-3-1.5 7h-15Z" />
            </svg>
        </button>
    {:else}
        <span class="make-master spacer" aria-hidden="true"></span>
    {/if}
</div>

<style>
    .seat {
        display: flex;
        align-items: center;
        gap: 0.65rem;
        min-height: 60px;
        padding: 0.45rem 0.65rem;
        border: 1px solid var(--cc-cfg-border, #232d48);
        border-radius: 0.65rem;
        background: rgb(11 16 32 / 0.55);
    }

    .seat.master {
        border-color: var(--cc-cfg-master, #5ea0ff);
        background: rgb(42 91 215 / 0.12);
    }

    .badge {
        flex-shrink: 0;
        width: 36px;
        height: 36px;
        border-radius: 50%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 0.85rem;
        font-weight: 700;
        color: #e2e8f0;
        background: rgb(35 45 72 / 0.9);
        border: 1px solid var(--cc-cfg-border, #232d48);
    }

    .badge.crown {
        color: #0b1020;
        background: var(--cc-cfg-master, #5ea0ff);
        border-color: var(--cc-cfg-master, #5ea0ff);
    }

    .crown-icon {
        display: block;
    }

    .body {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }

    .role {
        font-size: 0.8rem;
        font-weight: 600;
        color: #cbd5e1;
    }

    .you-row {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        min-width: 0;
    }

    .name-input {
        flex: 1;
        min-width: 0;
        min-height: 44px;
        padding: 0.25rem 0.15rem;
        border: none;
        background: transparent;
        color: var(--cc-cfg-master, #5ea0ff);
        font-weight: 600;
        font-size: 0.95rem;
        font-family: inherit;
    }

    .name-input:focus-visible {
        outline: 2px solid var(--cc-cfg-focus, #93c5fd);
        outline-offset: 2px;
        border-radius: 0.25rem;
    }

    .pencil {
        color: var(--cc-cfg-master, #5ea0ff);
        opacity: 0.85;
        display: inline-flex;
    }

    .you-chip {
        flex-shrink: 0;
        font-size: 0.7rem;
        font-weight: 700;
        letter-spacing: 0.02em;
        color: #0b1020;
        background: #94a3b8;
        border-radius: 999px;
        padding: 0.15rem 0.45rem;
    }

    .controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.4rem;
    }

    .diff {
        min-height: 44px;
        padding: 0.25rem 0.5rem;
        border: 1px solid var(--cc-cfg-border, #232d48);
        border-radius: 0.45rem;
        background: #0b1020;
        color: #e2e8f0;
        font: inherit;
    }

    .diff:focus-visible {
        outline: 2px solid var(--cc-cfg-focus, #93c5fd);
        outline-offset: 2px;
    }

    .segment {
        display: inline-flex;
        border: 1px solid var(--cc-cfg-border, #232d48);
        border-radius: 0.5rem;
        overflow: hidden;
    }

    .seg-btn {
        min-height: 44px;
        min-width: 44px;
        padding: 0 0.75rem;
        border: none;
        background: transparent;
        color: #94a3b8;
        font: inherit;
        font-size: 0.85rem;
        font-weight: 600;
        cursor: pointer;
        touch-action: manipulation;
    }

    .seg-btn[aria-pressed='true'] {
        background: var(--cc-cfg-accent, #2a5bd7);
        color: #f8fafc;
    }

    .seg-btn:focus-visible {
        outline: 2px solid var(--cc-cfg-focus, #93c5fd);
        outline-offset: -2px;
        z-index: 1;
    }

    .make-master {
        flex-shrink: 0;
        width: 44px;
        height: 44px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid var(--cc-cfg-border, #232d48);
        border-radius: 0.5rem;
        background: transparent;
        color: #94a3b8;
        cursor: pointer;
        touch-action: manipulation;
    }

    .make-master:hover {
        color: var(--cc-cfg-master, #5ea0ff);
        border-color: var(--cc-cfg-master, #5ea0ff);
    }

    .make-master:focus-visible {
        outline: 2px solid var(--cc-cfg-focus, #93c5fd);
        outline-offset: 2px;
    }

    .make-master.spacer {
        border: none;
        pointer-events: none;
        visibility: hidden;
    }
</style>
