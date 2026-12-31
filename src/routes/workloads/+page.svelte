<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { describe_stage } from '#lib/attributes.ts';
	import Filters from '#lib/components/Filters.svelte';
	import ResultPages from '#lib/components/ResultPages.svelte';
	import { format_currency, format_day } from '#lib/format.ts';
	import { get_customer_url, get_workload_url } from '#lib/urls.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Workloads · Pipeline</title>
</svelte:head>

<h1><Icon name="workload" /> Workloads</h1>

<Filters {...data} action={data.path} filters={data.search.filters}>
	<ResultPages
		{...data}
		names={['workload', 'workloads']}
		count={data.results.length}
	>
		<table>
			<thead>
				<tr>
					<th scope="col">Customer</th>
					<th scope="col">Workload</th>
					<th scope="col">Stage</th>
					<th scope="col" class="wide number">Size</th>
					<th scope="col" class="wide">Close date</th>
					<th scope="col" class="wide">Owners</th>
				</tr>
			</thead>
			<tbody>
				{#each data.results as { workload, size, close_date } (workload.id)}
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
						</th>
						<td>{describe_stage(workload.stage, data.choices.stages)}</td>
						<td class="wide number">
							{size === null ? '–' : format_currency(size, data.locale)}
						</td>
						<td class="wide short">
							{close_date === null ? '–' : format_day(close_date, data.locale)}
						</td>
						<td class="wide">{workload.owners.join(', ') || '–'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</ResultPages>
</Filters>
