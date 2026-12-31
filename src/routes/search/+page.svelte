<script lang="ts">
	import { goto } from '$app/navigation';
	import { attribute_names, describe_value } from '#lib/attributes.ts';
	import WorkloadCard from '#lib/components/WorkloadCard.svelte';
	import {
		format_currency,
		format_day,
		format_number,
		get_currency_symbol,
	} from '#lib/format.ts';
	import type { FacetName } from '#lib/server/api/pipeline_api.ts';
	import { get_customer_url, get_workload_url } from '#lib/urls.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const filters = $derived(data.search.filters);
	const { size_min, size_max, close_from, close_to } = $derived(filters);

	/** The title of each filter, and its choices in the order to show them */
	const facets = $derived.by(() => {
		const { choices } = data;
		const all: [FacetName, string, { id: string | number; name: string }[]][] =
			[
				[
					'type',
					'Show',
					[
						{ id: 'customer', name: 'Customers' },
						{ id: 'workload', name: 'Workloads' },
					],
				],
				['stage', 'Stage', choices.stages],
				['owner', 'Owner', data.participants],
				['segment', 'Segment', choices.segments],
				['region', 'Region', choices.regions],
				['industry', 'Industry', choices.industries],
				['cohort', 'Cohort', choices.cohorts],
				['competitor', 'Competitor', choices.competitors],
				[
					'source_environment',
					'Source environment',
					choices.source_environments,
				],
			];
		return all
			.map(([name, title, list]) => ({
				name,
				title,
				options: [...list, { id: '-', name: 'Not set' }].flatMap(
					({ id, name: text }) => {
						const value = String(id);
						const found = data.facets[name].find(
							(facet) => facet.value === value,
						);
						return found ? [{ value, text, count: found.count }] : [];
					},
				),
			}))
			.filter(({ options }) => options.length > 0);
	});

	const filter_count = $derived(
		Object.values(filters.values).flat().length +
			[size_min, size_max, close_from, close_to].filter(
				(value) => value !== undefined,
			).length,
	);

	function describe_stage(stage: number | null): string {
		const found = data.choices.stages.find(({ id }) => id === stage);
		if (!found) return 'No stage yet';
		return found.is_active ? found.name : `${found.name} (inactive)`;
	}

	// On a phone, the filters would otherwise push the results off the screen. A wide window always
	// shows them. They stay open while choosing several, because that doesn't load a new page.
	// svelte-ignore state_referenced_locally
	let is_filtering = $state(data.issues.length > 0);
	$effect(() => {
		if (data.issues.length > 0) is_filtering = true;
	});

	const get_issue = (name: string) =>
		data.issues.find(({ field }) => field === name)?.message;

	/** Applies a filter right away. Without JavaScript, there's a button for that. */
	function apply(event: Event & { currentTarget: HTMLFormElement }): void {
		const form = new FormData(event.currentTarget) as unknown as Iterable<
			[string, string]
		>;
		goto(`/search?${new URLSearchParams([...form])}`, { reset: false });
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

{#snippet range(
	name: string,
	label: string,
	value: string,
	type: 'text' | 'date',
)}
	<div>
		<label for={name}>{label}</label>
		<input
			id={name}
			{name}
			{type}
			value={get_issue(name) ? data.entered[name] : value}
			autocomplete="off"
			aria-invalid={get_issue(name) ? true : undefined}
			aria-describedby={get_issue(name) ? `${name}_issue` : undefined}
		/>
		{#if get_issue(name)}
			<span class="issue" id="{name}_issue">{get_issue(name)}</span>
		{/if}
	</div>
{/snippet}

<div class="layout">
	<details class="filters" bind:open={is_filtering}>
		<summary>Filters{filter_count > 0 ? ` (${filter_count})` : ''}</summary>
		<form
			action="/search"
			onchange={apply}
			onsubmit={() => (is_filtering = false)}
		>
			<input type="hidden" name="q" value={data.search.text} />
			{#each facets as { name, title, options } (name)}
				<fieldset>
					<legend>{title}</legend>
					{#each options as { value, text, count } (value)}
						<label class="check">
							<input
								type="checkbox"
								{name}
								{value}
								checked={filters.values[name]?.includes(value) ?? false}
							/>
							{text}
							<small>{format_number(count, data.locale)}</small>
						</label>
					{/each}
				</fieldset>
			{/each}
			<fieldset>
				<legend>Size ({get_currency_symbol(data.locale)})</legend>
				<div class="range">
					{@render range(
						'size_min',
						'From',
						size_min === undefined ? '' : format_number(size_min, data.locale),
						'text',
					)}
					{@render range(
						'size_max',
						'To',
						size_max === undefined ? '' : format_number(size_max, data.locale),
						'text',
					)}
				</div>
			</fieldset>
			<fieldset>
				<legend>{attribute_names.close_date}</legend>
				<div class="range dates">
					{@render range('close_from', 'From', close_from ?? '', 'date')}
					{@render range('close_to', 'To', close_to ?? '', 'date')}
				</div>
			</fieldset>
			<div class="actions">
				<button class="quiet">Show results</button>
				{#if filter_count > 0}
					<a
						href={data.search.text
							? `/search?${new URLSearchParams({ q: data.search.text })}`
							: '/search'}
					>
						Clear filters
					</a>
				{/if}
			</div>
		</form>
	</details>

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
</div>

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

	.filters {
		margin-bottom: var(--space_m);
		padding-inline: var(--space_m);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}

	fieldset {
		margin-bottom: var(--space_m);
	}

	label.check {
		min-height: 2.25rem;
	}

	label.check small {
		margin-inline-start: auto;
	}

	.range {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space_s);
	}

	.range label {
		font-weight: 400;
	}

	.range input {
		padding-inline: var(--space_s);
	}

	.actions,
	nav {
		display: flex;
		align-items: center;
		gap: var(--space_m);
		margin-block: var(--space_m);
	}

	@media (min-width: 48rem) {
		.layout {
			display: grid;
			grid-template-columns: 17rem 1fr;
			align-items: start;
			gap: var(--space_l);
		}

		.dates {
			grid-template-columns: 1fr;
		}

		/* There's enough space to always show the filters, if the browser can do that. */
		@supports selector(::details-content) {
			.filters::details-content {
				display: block;
				content-visibility: visible;
			}

			summary {
				pointer-events: none;
				list-style: none;
			}
		}
	}
</style>
