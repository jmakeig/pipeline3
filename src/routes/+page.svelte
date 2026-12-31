<script lang="ts">
	import { format_currency, format_date, format_day } from '#lib/format.ts';
	import type {
		PrioritizedWorkload,
		PriorityReason,
	} from '#lib/server/api/pipeline_api.ts';
	import { get_customer_url, get_workload_url } from '#lib/urls.ts';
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
	function describe_rest(item: PrioritizedWorkload): string {
		const { workload, is_finished, size, close_date } = item;
		const reason = is_finished ? null : item.reason;
		return [
			is_finished || reason?.type === 'stage_duration'
				? ''
				: workload.stage === null
					? 'No stage yet'
					: get_stage_name(workload.stage),
			size !== null && reason?.type !== 'size'
				? format_currency(size, data.locale)
				: '',
			close_date && reason?.type !== 'close_date'
				? `close date ${format_day(close_date, data.locale)}`
				: '',
			workload.owners.join(', '),
		]
			.filter(Boolean)
			.join(' · ');
	}
</script>

<svelte:head>
	<title>Pipeline</title>
</svelte:head>

<h1>What to work on next</h1>

<ol>
	{#each data.priorities as item (item.workload.id)}
		<li class="card">
			<h2>
				<a href={get_workload_url(item.workload.customer, item.workload)}>
					{item.workload.name ?? 'Unnamed workload'}
				</a>
			</h2>
			<div class="customer">
				<a href={get_customer_url(item.workload.customer)}>
					{item.workload.customer.name}
				</a>
				{#if item.role}
					<span class="role">
						{item.role === 'owner' ? 'You own this' : 'You collaborate on this'}
					</span>
				{/if}
			</div>
			{#if describe_main(item)}
				<div class="reason">{describe_main(item)}</div>
			{/if}
			<small>{describe_rest(item)}</small>
			{#if !item.workload.name}
				<small>
					Started {format_date(
						item.workload.started_at,
						data.locale,
						data.time_zone,
					)}{#if item.workload.latest_comment}: “{item.workload
							.latest_comment}”{/if}
				</small>
			{/if}
		</li>
	{:else}
		<li>There’s nothing to work on yet.</li>
	{/each}
</ol>

<p>
	{#if data.show_all}
		<a href="/">Hide inactive and live workloads</a>
	{:else}
		<a href="/?all">Show inactive and live workloads too</a>
	{/if}
</p>

<style>
	ol {
		display: grid;
		gap: var(--space_s);
		margin: 0 0 var(--space_l);
		padding: 0;
		list-style: none;
	}

	h2 {
		margin: 0;
	}

	.customer {
		display: flex;
		flex-wrap: wrap;
		column-gap: var(--space_m);
	}

	.role {
		color: var(--text_muted);
	}

	.reason {
		margin-top: var(--space_xs);
		font-weight: 600;
	}

	small {
		display: block;
	}
</style>
