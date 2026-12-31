<script lang="ts">
	import { describe_stage } from '#lib/attributes.ts';
	import { format_currency, format_day } from '#lib/format.ts';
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

	/** Why a workload is where it is in the list or, if there's nothing left to do, how it ended */
	function describe_main({
		is_finished,
		workload,
		reason,
	}: PrioritizedWorkload): string {
		if (is_finished) return describe_stage(workload.stage, data.stages);
		return reason ? describe_reason(reason) : '–';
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

	/** The owners, and whether whoever is signed in is one of them or helps them */
	function describe_owners({ workload, role }: PrioritizedWorkload): string {
		const owners = workload.owners.join(', ');
		if (role === 'owner') {
			return workload.owners.length > 1 ? `${owners} (you too)` : 'You';
		}
		if (role === 'collaborator')
			return owners ? `${owners}, with you` : 'With you';
		return owners || '–';
	}
</script>

<svelte:head>
	<title>Pipeline</title>
</svelte:head>

<h1>What to work on next</h1>

{#if data.priorities.length > 0}
	<div class="list">
		<table>
			<thead>
				<tr>
					<th scope="col">Customer</th>
					<th scope="col">Workload</th>
					<th scope="col">Why now</th>
					<th scope="col" class="wide">Stage</th>
					<th scope="col" class="wide number">Size</th>
					<th scope="col" class="wide">Close date</th>
					<th scope="col" class="wide">Owners</th>
				</tr>
			</thead>
			<tbody>
				{#each data.priorities as item (item.workload.id)}
					{const { workload, size, close_date } = $derived(item)}
					<tr>
						<td>
							<a href={get_customer_url(workload.customer)}>
								{workload.customer.name}
							</a>
						</td>
						<th scope="row">
							<a href={get_workload_url(workload.customer, workload)}>
								{workload.name ?? 'Unnamed workload'}
							</a>
							<!-- Without a name, this helps to recognize it. -->
							{#if !workload.name && workload.latest_comment}
								<small>“{workload.latest_comment}”</small>
							{/if}
						</th>
						<td class="main short">{describe_main(item)}</td>
						<td class="wide">{describe_stage(workload.stage, data.stages)}</td>
						<td class="wide number">
							{size === null ? '–' : format_currency(size, data.locale)}
						</td>
						<td class="wide short">
							{close_date === null ? '–' : format_day(close_date, data.locale)}
						</td>
						<td class="wide">{describe_owners(item)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else}
	<p>There’s nothing to work on yet.</p>
{/if}

<p class="more">
	{#if data.show_all}
		<a href="/">Hide inactive and live workloads</a>
	{:else}
		<a href="/?all">Show inactive and live workloads too</a>
	{/if}
</p>

<style>
	/* Room for every column on one line */
	:global(main):has(.main) {
		max-width: 76rem;
	}

	.main {
		font-weight: 600;
	}

	/* For a name so long that the table doesn't fit, so that the page itself never scrolls sideways */
	.list {
		overflow-x: auto;
	}

	/* As much of the comment as fits on one line, without making the column wider */
	th small {
		display: block;
		overflow: hidden;
		contain: inline-size;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.more {
		margin-top: var(--space_l);
	}
</style>
