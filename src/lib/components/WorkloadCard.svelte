<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { page } from '$app/state';
	import { format_date } from '#lib/format.ts';
	import type { WorkloadSummary } from '#lib/server/api/pipeline_api.ts';
	import { get_customer_url, get_workload_url } from '#lib/urls.ts';

	interface Props {
		workload: WorkloadSummary;
		/** What's known about it, some of which can be empty */
		details: (string | null | undefined)[];
		matched_comment?: string | null;
	}

	let { workload, details, matched_comment = null }: Props = $props();

	// Without a name, the latest comment helps to recognize it.
	const comment = $derived(
		matched_comment ?? (workload.name ? null : workload.latest_comment),
	);
</script>

<div class="card">
	<h2>
		<Icon name="workload" label="Workload" />
		<a href={get_workload_url(workload.customer, workload)}>
			{workload.name ?? 'Unnamed workload'}
		</a>
	</h2>
	<div>
		<a href={get_customer_url(workload.customer)}>{workload.customer.name}</a>
	</div>
	<small>
		{[
			...details,
			workload.name
				? ''
				: `started ${format_date(workload.started_at, page.data.locale, page.data.time_zone)}`,
			workload.owners.join(', '),
		]
			.filter(Boolean)
			.join(' · ')}
	</small>
	{#if comment}<small>“{comment}”</small>{/if}
</div>

<style>
	h2 {
		margin: 0;
	}

	small {
		display: block;
	}
</style>
