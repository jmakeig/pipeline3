<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { describe_stage, describe_value } from '#lib/attributes.ts';
	import Filters from '#lib/components/Filters.svelte';
	import ResultPages from '#lib/components/ResultPages.svelte';
	import WorkloadCard from '#lib/components/WorkloadCard.svelte';
	import { format_currency, format_day } from '#lib/format.ts';
	import { get_customer_url, get_workload_url } from '#lib/urls.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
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
	action={data.path}
	filters={data.search.filters}
	kept={{ q: data.search.text }}
>
	<ResultPages
		{...data}
		names={['result', 'results']}
		count={data.results.length}
	>
		<ul class="plain">
			{#each data.results as result (result.type === 'customer' ? result.customer.id : result.workload.id)}
				<li>
					{#if result.type === 'workload'}
						<WorkloadCard
							workload={result.workload}
							details={[
								describe_stage(result.workload.stage, data.choices.stages),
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
	</ResultPages>
</Filters>

{#snippet customer_card({
	customer,
	workloads,
	matched_comment,
}: Extract<(typeof data.results)[number], { type: 'customer' }>)}
	<div class="card">
		<h2>
			<Icon name="customer" />
			<a href={get_customer_url(customer)}>{customer.name}</a>
		</h2>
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
					<small>{describe_stage(workload.stage, data.choices.stages)}</small>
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
</style>
