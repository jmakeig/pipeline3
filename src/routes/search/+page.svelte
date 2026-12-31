<script lang="ts">
	import { describe_value } from '#lib/attributes.ts';
	import Filters from '#lib/components/Filters.svelte';
	import WorkloadCard from '#lib/components/WorkloadCard.svelte';
	import { format_currency, format_day, format_number } from '#lib/format.ts';
	import { get_customer_url, get_workload_url } from '#lib/urls.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	function describe_stage(stage: number | null): string {
		const found = data.choices.stages.find(({ id }) => id === stage);
		if (!found) return 'No stage yet';
		return found.is_active ? found.name : `${found.name} (inactive)`;
	}
</script>

<svelte:head>
	<title>
		{data.search.text ? `${data.search.text} · Search` : 'Search'} · Pipeline
	</title>
</svelte:head>

<h1>
	{data.search.text
		? `Results for “${data.search.text}”`
		: 'Customers and workloads'}
</h1>

<Filters
	{...data}
	action="/search"
	filters={data.search.filters}
	kept={{ q: data.search.text }}
>
	<div class="results">
		<p role="status">
			{#if data.results.length > 0}
				{data.total === 1
					? '1 result'
					: `${format_number(data.total, data.locale)} results`}{data.previous_url ||
				data.next_url
					? `, showing ${format_number(data.first, data.locale)} to ${format_number(
							data.first + data.results.length - 1,
							data.locale,
						)}`
					: ''}
			{:else}
				Nothing found.
			{/if}
		</p>
		<ul class="plain">
			{#each data.results as result (result.type === 'customer' ? result.customer.id : result.workload.id)}
				<li>
					{#if result.type === 'workload'}
						<WorkloadCard
							workload={result.workload}
							details={[
								describe_stage(result.workload.stage),
								result.size === null
									? ''
									: format_currency(result.size, data.locale),
								result.close_date &&
									`close date ${format_day(result.close_date, data.locale)}`,
							]}
							matched_comment={result.matched_comment}
						/>
					{:else}
						{@render customer_card(result)}
					{/if}
				</li>
			{/each}
		</ul>
		{#if data.previous_url || data.next_url}
			<nav aria-label="Pages of results">
				{#if data.previous_url}<a href={data.previous_url}>Previous</a>{/if}
				{#if data.next_url}<a href={data.next_url}>Next</a>{/if}
			</nav>
		{/if}
	</div>
</Filters>

{#snippet customer_card({
	customer,
	workloads,
	matched_comment,
}: Extract<(typeof data.results)[number], { type: 'customer' }>)}
	<div class="card">
		<h2><a href={get_customer_url(customer)}>{customer.name}</a></h2>
		<small>
			{[
				'Customer',
				...(['segment', 'region', 'industry'] as const).map((attribute) => {
					const value = customer[attribute];
					return value && describe_value(attribute, value, data);
				}),
			]
				.filter(Boolean)
				.join(' · ')}
		</small>
		{#if matched_comment}<small>“{matched_comment}”</small>{/if}
		<ul class="workloads">
			{#each workloads as workload (workload.id)}
				<li>
					<a href={get_workload_url(customer, workload)}>
						{workload.name ?? 'Unnamed workload'}
					</a>
					<small>{describe_stage(workload.stage)}</small>
				</li>
			{/each}
		</ul>
	</div>
{/snippet}

<style>
	h2 {
		margin: 0;
	}

	.card > small {
		display: block;
	}

	.workloads {
		margin: var(--space_s) 0 0;
		padding-inline-start: var(--space_l);
	}

	nav {
		display: flex;
		align-items: center;
		gap: var(--space_m);
		margin-block: var(--space_m);
	}
</style>
