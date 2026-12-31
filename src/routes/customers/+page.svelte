<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { describe_value } from '#lib/attributes.ts';
	import Filters from '#lib/components/Filters.svelte';
	import ResultPages from '#lib/components/ResultPages.svelte';
	import { format_number } from '#lib/format.ts';
	import type { Customer } from '#lib/server/api/pipeline_api.ts';
	import { get_customer_url } from '#lib/urls.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const describe = (
		customer: Customer,
		attribute: 'segment' | 'region' | 'industry',
	) => {
		const value = customer[attribute];
		return value === null ? '–' : describe_value(attribute, value, data);
	};
</script>

<svelte:head>
	<title>Customers · Pipeline</title>
</svelte:head>

<h1><Icon name="customer" /> Customers</h1>

<Filters
	{...data}
	action={data.path}
	filters={data.search.filters}
	has_workload_filters={false}
>
	<ResultPages
		{...data}
		names={['customer', 'customers']}
		count={data.results.length}
	>
		<table>
			<thead>
				<tr>
					<th scope="col">Customer</th>
					<th scope="col">Segment</th>
					<th scope="col" class="wide">Region</th>
					<th scope="col" class="wide">Industry</th>
					<th scope="col" class="wide">Owners</th>
					<th scope="col" class="number">Workloads</th>
				</tr>
			</thead>
			<tbody>
				{#each data.results as { customer, workloads } (customer.id)}
					<tr>
						<th scope="row">
							<a href={get_customer_url(customer)}>{customer.name}</a>
						</th>
						<td>{describe(customer, 'segment')}</td>
						<td class="wide">{describe(customer, 'region')}</td>
						<td class="wide">{describe(customer, 'industry')}</td>
						<td class="wide">
							{customer.owners
								.map((owner) => describe_value('owners', owner, data))
								.join(', ') || '–'}
						</td>
						<td class="number">
							{format_number(workloads.length, data.locale)}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</ResultPages>
</Filters>
