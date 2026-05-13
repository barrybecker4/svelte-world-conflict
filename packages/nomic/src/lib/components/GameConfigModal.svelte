<script lang="ts">
    import { untrack } from 'svelte';
    import { Modal, Button, Panel } from 'shared-ui';
    import type { GameRosterSlot } from '$lib/game/initialState';
    import { MAX_PLAYERS, MIN_PLAYERS_TO_START } from '$lib/game/constants';

    type Row = { kind: 'human' | 'ai'; displayName: string };

    interface Props {
        open: boolean;
        hostName: string;
        busy?: boolean;
        error?: string | null;
        onClose: () => void;
        onConfirm: (roster: GameRosterSlot[]) => void | Promise<void>;
    }

    let { open, hostName, busy = false, error = null, onClose, onConfirm }: Props = $props();

    let playerCount = $state(Math.max(MIN_PLAYERS_TO_START, 4));
    let rows = $state<Row[]>([]);

    function defaultRows(n: number, host: string): Row[] {
        const out: Row[] = [{ kind: 'human', displayName: host }];
        for (let i = 1; i < n; i++) {
            out.push({ kind: 'ai', displayName: '' });
        }
        return out;
    }

    $effect(() => {
        if (!open) return;
        untrack(() => {
            const host = hostName.trim() || 'Host';
            playerCount = Math.max(MIN_PLAYERS_TO_START, 4);
            rows = defaultRows(playerCount, host);
        });
    });

    function onCountChange() {
        const n = Math.min(
            MAX_PLAYERS,
            Math.max(MIN_PLAYERS_TO_START, Number(playerCount))
        );
        playerCount = n;
        const host = hostName.trim() || 'Host';
        const next: Row[] = [{ kind: 'human', displayName: host }];
        for (let i = 1; i < n; i++) {
            next.push(rows[i] ?? { kind: 'ai', displayName: '' });
        }
        rows = next;
    }

    function setKind(i: number, kind: 'human' | 'ai') {
        rows = rows.map((r, j) =>
            j === i
                ? {
                      kind,
                      displayName:
                          kind === 'human' && j > 0 ? r.displayName : kind === 'ai' ? '' : r.displayName
                  }
                : r
        );
    }

    function updateName(i: number, v: string) {
        rows = rows.map((row, j) => (j === i ? { ...row, displayName: v } : row));
    }

    function toRoster(): GameRosterSlot[] {
        return rows.map((r, i): GameRosterSlot => {
            if (i === 0) {
                return { kind: 'human' };
            }
            if (r.kind === 'ai') {
                return { kind: 'ai', name: r.displayName.trim() || undefined };
            }
            return { kind: 'human', name: r.displayName.trim() || undefined };
        });
    }

    async function submit() {
        await onConfirm(toRoster());
    }

    function labelForRow(i: number, r: Row): string {
        if (i === 0) return 'Host';
        if (r.kind === 'ai') return r.displayName.trim() || `CPU ${i + 1}`;
        return r.displayName.trim() || 'Open seat';
    }
</script>

<Modal
    isOpen={open}
    title="Configure new game"
    width="min(520px, 96vw)"
    height="auto"
    onclose={onClose}
    showCloseButton={!busy}
>
    {#snippet children()}
        <Panel variant="default" size="sm" customClass="config-inner">
            <p class="help">
                Choose {MIN_PLAYERS_TO_START}–{MAX_PLAYERS} players. Easy AI joins immediately; extra humans can use
                open seats from the lobby.
            </p>

            <label class="field">
                <span>Total players</span>
                <select
                    class="select"
                    bind:value={playerCount}
                    onchange={onCountChange}
                    disabled={busy}
                >
                    {#each Array.from({ length: MAX_PLAYERS - MIN_PLAYERS_TO_START + 1 }, (_, k) => k + MIN_PLAYERS_TO_START) as n (n)}
                        <option value={n}>{n}</option>
                    {/each}
                </select>
            </label>

            <div class="table-wrap">
                <table class="roster">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Type</th>
                            <th>Name</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each rows as r, i (i)}
                            <tr>
                                <td class="num">{i + 1}</td>
                                <td>
                                    {#if i === 0}
                                        <span class="pill human">Human</span>
                                    {:else}
                                        <select
                                            class="select compact"
                                            value={r.kind}
                                            onchange={(e) =>
                                                setKind(i, (e.currentTarget as HTMLSelectElement).value as 'human' | 'ai')}
                                            disabled={busy}
                                        >
                                            <option value="human">Human</option>
                                            <option value="ai">AI (easy)</option>
                                        </select>
                                    {/if}
                                </td>
                                <td>
                                    {#if i === 0}
                                        <span class="ro">{hostName.trim() || '—'}</span>
                                    {:else if r.kind === 'ai'}
                                        <input
                                            class="inp"
                                            type="text"
                                            placeholder={`CPU ${i + 1}`}
                                            value={r.displayName}
                                            oninput={(e) =>
                                                updateName(i, (e.currentTarget as HTMLInputElement).value)}
                                            disabled={busy}
                                        />
                                    {:else}
                                        <input
                                            class="inp"
                                            type="text"
                                            placeholder="Optional — empty means open seat"
                                            value={r.displayName}
                                            oninput={(e) =>
                                                updateName(i, (e.currentTarget as HTMLInputElement).value)}
                                            disabled={busy}
                                        />
                                    {/if}
                                </td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>

            <p class="preview">Preview: {rows.map((r, i) => labelForRow(i, r)).join(', ')}</p>

            {#if error}
                <p class="err">{error}</p>
            {/if}
        </Panel>
    {/snippet}

    {#snippet footer()}
        <div class="footer">
            <Button variant="ghost" onclick={onClose} disabled={busy}>Cancel</Button>
            <Button variant="primary" onclick={() => void submit()} disabled={busy}>
                {busy ? 'Creating…' : 'Create game'}
            </Button>
        </div>
    {/snippet}
</Modal>

<style>
    :global(.config-inner) {
        padding: 0;
    }
    .help {
        margin: 0 0 1rem;
        font-size: 0.88rem;
        color: #a1a1aa;
        line-height: 1.4;
    }
    .field {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        margin-bottom: 0.75rem;
        font-size: 0.85rem;
        color: #d4d4d8;
    }
    .select {
        padding: 0.4rem 0.5rem;
        border-radius: 0.5rem;
        border: 1px solid #3f3f46;
        background: #18181b;
        color: #fafafa;
        max-width: 8rem;
    }
    .select.compact {
        max-width: 10rem;
    }
    .table-wrap {
        overflow-x: auto;
        margin-bottom: 0.5rem;
    }
    .roster {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.85rem;
    }
    .roster th {
        text-align: left;
        color: #a1a1aa;
        font-weight: 600;
        padding: 0.35rem 0.5rem;
        border-bottom: 1px solid #3f3f46;
    }
    .roster td {
        padding: 0.45rem 0.5rem;
        border-bottom: 1px solid #27272a;
        vertical-align: middle;
    }
    .num {
        color: #71717a;
        width: 2rem;
    }
    .pill {
        display: inline-block;
        padding: 0.15rem 0.45rem;
        border-radius: 999px;
        font-size: 0.72rem;
        font-weight: 600;
        text-transform: uppercase;
    }
    .pill.human {
        background: rgba(59, 130, 246, 0.2);
        color: #93c5fd;
    }
    .ro {
        color: #e4e4e7;
    }
    .inp {
        width: 100%;
        min-width: 12rem;
        padding: 0.35rem 0.5rem;
        border-radius: 0.45rem;
        border: 1px solid #3f3f46;
        background: #0c0c0e;
        color: #fafafa;
    }
    .preview {
        font-size: 0.78rem;
        color: #71717a;
        margin: 0.5rem 0 0;
    }
    .err {
        color: #f87171;
        margin: 0.5rem 0 0;
        font-size: 0.88rem;
    }
    .footer {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
    }
</style>
