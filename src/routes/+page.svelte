<script lang="ts">
	import WorkloadCard from '#lib/components/WorkloadCard.svelte';
	import { format_currency, format_day } from '#lib/format.ts';
	import type {
		PrioritizedWorkload,
		PriorityReason,
	} from '#lib/server/api/pipeline_api.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const get_stage_name = (stage: number) =>
		data.stages.find(({ id }) => id === stage)?.name;

	const count_days = (days: number) => (days === 1 ? '1 day' : `${days} days`);

	/** The most important thing to know about a workload */
	function describe_main({
		is_finished,
		workload,
		reason,
	}: PrioritizedWorkload): string | undefined {
		if (is_finished) return get_stage_name(workload.stage!);
		return reason ? describe_reason(reason) : undefined;
	}

	function describe_reason(reason: PriorityReason): string {
		if (reason.type === 'size') {
			return `Size: ${format_currency(reason.amount, data.locale)}`;
		}
		const { days } = reason;
		if (reason.type === 'stage_duration') {
			return `In ${get_stage_name(reason.stage)} for ${count_days(days)}`;
		}
		if (days < 0) return `${count_days(-days)} past its close date`;
		if (days === 0) return 'Closes today';
		if (days === 1) return 'Closes tomorrow';
		return `Closes in ${count_days(days)}`;
	}

	/** Everything else that's known, without repeating that */
	function get_details(item: PrioritizedWorkload): string[] {
		const { workload, is_finished, size, close_date } = item;
		const reason = is_finished ? null : item.reason;
		return [
			is_finished || reason?.type === 'stage_duration'
				? ''
				: workload.stage === null
					? 'No stage yet'
					: (get_stage_name(workload.stage) ?? ''),
			size !== null && reason?.type !== 'size'
				? format_currency(size, data.locale)
				: '',
			close_date && reason?.type !== 'close_date'
				? `close date ${format_day(close_date, data.locale)}`
				: '',
		];
	}
</script>

<svelte:head>
	<title>Pipeline</title>
</svelte:head>

<h1>What to work on next</h1>

<ol class="plain">
	{#each data.priorities as item (item.workload.id)}
		<li>
			<WorkloadCard
				workload={item.workload}
				role={item.role}
				main={describe_main(item)}
				details={get_details(item)}
			/>
		</li>
	{:else}
		<li>There’s nothing to work on yet.</li>
	{/each}
</ol>

<p class="more">
	{#if data.show_all}
		<a href="/">Hide inactive and live workloads</a>
	{:else}
		<a href="/?all">Show inactive and live workloads too</a>
	{/if}
</p>

<style>
	.more {
		margin-top: var(--space_l);
	}
</style>
