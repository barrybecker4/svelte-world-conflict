<script lang="ts">
    import { Modal, Button } from 'shared-ui';
    import type { AcquisitionImpactReport, MacroState } from '#lib/game/types.js';
    import type { CurrencyMode } from '#lib/game/utils/currencyDisplay.js';
    import { formatAcquisitionImpactRowAmount } from '#lib/client/acquisitionImpactFormatting.js';

    interface Props {
        isOpen: boolean;
        report: AcquisitionImpactReport | null;
        macro: MacroState | null;
        currencyMode: CurrencyMode;
        formatShares?: (n: number) => string;
        onclose: () => void;
    }

    let {
        isOpen,
        report,
        macro,
        currencyMode,
        formatShares = n => n.toLocaleString(undefined, { maximumFractionDigits: 4 }),
        onclose
    }: Props = $props();

    function fmtDelta(n: number): string {
        if (n === 0) return '0';
        const sign = n > 0 ? '+' : '';
        return sign + n.toLocaleString(undefined, { maximumFractionDigits: 4 });
    }

    function isMoneyRow(key: string): boolean {
        return (
            key === 'cash' ||
            key === 'gold' ||
            key === 'stock_index' ||
            key === 'bond_index' ||
            key === 'real_estate' ||
            key === 'bitcoin'
        );
    }

    function formatMoneyCell(key: string, raw: number): string {
        return formatAcquisitionImpactRowAmount(key, raw, macro, currencyMode);
    }
</script>

<Modal {isOpen} title="Acquisition complete" width="720px" height="auto" {onclose}>
    {#if report}
        <p class="mb-4 text-gray-300">
            You acquired <span class="font-semibold text-white">{report.targetCompanyName}</span>. Changes to your
            company:
        </p>
        <div class="max-h-[60vh] overflow-x-auto overflow-y-auto pr-1">
            <table class="w-full border-collapse text-sm">
                <thead>
                    <tr class="border-b border-gray-600 text-left text-gray-400">
                        <th class="py-2 pr-2">Metric</th>
                        <th class="py-2 pr-2 text-right">Previous</th>
                        <th class="py-2 pr-2 text-right">Change</th>
                        <th class="py-2 text-right">New</th>
                    </tr>
                </thead>
                <tbody>
                    {#each report.rows as row (row.key)}
                        <tr class="border-b border-gray-700/80">
                            <td class="py-1.5 pr-2 text-gray-200">{row.label}</td>
                            <td class="py-1.5 pr-2 text-right tabular-nums">
                                {#if isMoneyRow(row.key)}
                                    {formatMoneyCell(row.key, row.previous)}
                                {:else}
                                    {row.previous.toLocaleString()}
                                {/if}
                            </td>
                            <td
                                class="py-1.5 pr-2 text-right tabular-nums {row.delta > 0
                                    ? 'text-green-400'
                                    : row.delta < 0
                                      ? 'text-red-400'
                                      : 'text-gray-400'}"
                            >
                                {#if isMoneyRow(row.key)}
                                    {row.delta === 0 ? '—' : formatMoneyCell(row.key, row.delta)}
                                {:else}
                                    {fmtDelta(row.delta)}
                                {/if}
                            </td>
                            <td class="py-1.5 text-right text-gray-100 tabular-nums">
                                {#if isMoneyRow(row.key)}
                                    {formatMoneyCell(row.key, row.next)}
                                {:else}
                                    {row.next.toLocaleString()}
                                {/if}
                            </td>
                        </tr>
                    {/each}
                    {#if report.stakeRows.length > 0}
                        <tr class="text-gray-400">
                            <td colspan="4" class="pt-3 pb-1 text-xs tracking-wide uppercase"
                                >Stake in other companies (shares)</td
                            >
                        </tr>
                        {#each report.stakeRows as stake (stake.founderId)}
                            <tr class="border-b border-gray-700/80">
                                <td class="py-1.5 pr-2 text-gray-200">{stake.companyName}</td>
                                <td class="py-1.5 pr-2 text-right tabular-nums">{formatShares(stake.previous)}</td>
                                <td
                                    class="py-1.5 pr-2 text-right tabular-nums {stake.delta > 0
                                        ? 'text-green-400'
                                        : stake.delta < 0
                                          ? 'text-red-400'
                                          : 'text-gray-400'}">{fmtDelta(stake.delta)}</td
                                >
                                <td class="py-1.5 text-right text-gray-100 tabular-nums">{formatShares(stake.next)}</td>
                            </tr>
                        {/each}
                    {/if}
                    {#if report.milestonesGained > 0 || report.patentsGained > 0}
                        <tr class="text-gray-400">
                            <td colspan="4" class="pt-3 pb-1 text-xs tracking-wide uppercase"
                                >Tech merged from target</td
                            >
                        </tr>
                        <tr class="border-b border-gray-700/80">
                            <td class="py-1.5 pr-2 text-gray-200" colspan="4">
                                Additional milestones absorbed: {report.milestonesGained}. Additional patents absorbed:
                                {report.patentsGained}.
                            </td>
                        </tr>
                    {/if}
                </tbody>
            </table>
        </div>
        <div class="mt-6 flex justify-end">
            <Button onclick={onclose}>OK</Button>
        </div>
    {/if}
</Modal>
