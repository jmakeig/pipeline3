<script lang="ts">
	import { page } from '$app/state';
	import { format_date } from '#lib/format.ts';
	import type { Role, WorkloadSummary } from '#lib/server/api/pipeline_api.ts';
	import { get_customer_url, get_workload_url } from '#lib/urls.ts';

	interface Props {
		workload: WorkloadSummary;
		/** That of whoever is signed in */
		role?: Role | null;
		/** The most important thing to know about it */
		main?: string;
		/** Everything else that's known, some of which can be empty */
		details: (string | null | undefined)[];
		matched_comment?: string | null;
	}

	let {
		workload,
		role = null,
		main,
		details,
		matched_comment = null,
	}: Props = $props();

	// Without a name, the latest comment helps to recognize it.
	const comment = $derived(
		matched_comment ?? (workload.name ? null : workload.latest_comment),
	);
</script>

<div class="card">
	<h2>
		<a href={get_workload_url(workload.customer, workload)}>
			{workload.name ?? 'Unnamed workload'}
		</a>
	</h2>
	<div class="customer">
		<a href={get_customer_url(workload.customer)}>{workload.customer.name}</a>
		{#if role}
			<span class="role">
				{role === 'owner' ? 'You own this' : 'You collaborate on this'}
			</span>
		{/if}
	</div>
	{#if main}<div class="main">{main}</div>{/if}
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

	.customer {
		display: flex;
		flex-wrap: wrap;
		column-gap: var(--space_m);
	}

	.role {
		color: var(--text_muted);
	}

	.main {
		margin-top: var(--space_xs);
		font-weight: 600;
	}

	small {
		display: block;
	}
</style>
