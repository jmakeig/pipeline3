<script lang="ts">
	import Filters from '#lib/components/Filters.svelte';
	import { list_facet_choices } from '#lib/facets.ts';
	import { format_day, format_number } from '#lib/format.ts';
	import { require_value } from '#lib/require_value.ts';
	import type {
		DurationSummary,
		VelocityStep,
	} from '#lib/server/api/pipeline_api.ts';
	import { get_workload_url } from '#lib/urls.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const day = 24 * 60 * 60 * 1000;

	/** Without the unit, for a column of them. A tenth of a day is as precise as valid times are. */
	function format_days(milliseconds: number | null): string {
		if (milliseconds === null) return '–';
		return format_number(
			Math.round((milliseconds / day) * 10) / 10,
			data.locale,
		);
	}

	const get_stage_name = (stage: number) =>
		data.choices.stages.find(({ id }) => id === stage)?.name ?? String(stage);

	const describe_step = ({ from_stage, to_stage }: VelocityStep) =>
		`${get_stage_name(from_stage)} to ${get_stage_name(to_stage)}`;

	const facet_choices = $derived(
		list_facet_choices(data.choices, data.participants),
	);
	const get_facet = (facet: string) =>
		require_value(
			facet_choices.find(({ name }) => name === facet),
			`facet ${facet}`,
		);

	const compared = $derived(get_facet(data.options.compare_by));
	/** In the same order as everywhere else, so that it doesn't depend on the figures */
	const comparison = $derived(
		compared.options.flatMap(({ value, text }) => {
			const found = data.comparison.find((each) => each.value === value);
			return found ? [{ ...found, name: text }] : [];
		}),
	);
	const trend = $derived(
		data.trend.map((each) => ({
			...each,
			name: `Q${each.quarter} ${each.year}`,
		})),
	);
	const step_name = $derived(describe_step(data.step));
	const step_param = $derived(
		data.options.step
			? `${data.options.step.from_stage}-${data.options.step.to_stage}`
			: '',
	);
</script>

<svelte:head>
	<title>Sales velocity · Pipeline</title>
</svelte:head>

<h1>Sales velocity</h1>

{#snippet figures({ median, average, count }: DurationSummary)}
	<td class="median">{format_days(median)}</td>
	<td>{format_days(average)}</td>
	<td>{format_number(count, data.locale)}</td>
{/snippet}

{#snippet headings(first: string)}
	<thead>
		<tr>
			<th scope="col">{first}</th>
			<th scope="col">Median</th>
			<th scope="col">Average</th>
			<th scope="col">Count</th>
		</tr>
	</thead>
{/snippet}

<!-- The bars show the median, which is also next to them as a number. -->
{#snippet chart(title: string, rows: ({ name: string } & DurationSummary)[])}
	{const longest = $derived(Math.max(...rows.map(({ median }) => median ?? 0)))}
	<table>
		{@render headings(title)}
		<tbody>
			{#each rows as row (row.name)}
				<tr>
					<th scope="row">
						{row.name}
						<div class="track" aria-hidden="true">
							{#if row.median}
								<div
									class="bar"
									style:width="{(100 * row.median) / longest}%"
								></div>
							{/if}
						</div>
					</th>
					{@render figures(row)}
				</tr>
			{/each}
		</tbody>
	</table>
{/snippet}

<Filters
	action={data.path}
	filters={data.options.filters}
	facets={data.facets}
	choices={data.choices}
	participants={data.participants}
	issues={data.issues}
	entered={data.entered}
	locale={data.locale}
	kept={{
		step: step_param,
		compare_by: data.options.compare_by,
	}}
	extra_count={data.options.as_of ? 1 : 0}
>
	{#snippet extra(field)}
		{@render field('as_of', 'As of', data.options.as_of ?? '', 'date')}
	{/snippet}

	<div>
		<p role="status">
			How many days workloads took between stages, for
			{data.total === 1
				? '1 workload'
				: `${format_number(data.total, data.locale)} workloads`}{data.options
				.as_of
				? `, as recorded by the end of ${format_day(data.options.as_of, data.locale)}`
				: ''}. Going back to an earlier stage and time spent inactive count too.
		</p>

		<table>
			{@render headings('Days from')}
			<tbody>
				{#each data.steps as step (step.url)}
					<tr class={{ selected: step.is_selected }}>
						<th scope="row">
							<a
								href={step.url}
								aria-current={step.is_selected ? 'true' : undefined}
								data-sveltekit-reset="false"
							>
								{describe_step(step)}
							</a>
							{#if step.is_full_cycle}<small>Full cycle</small>{/if}
						</th>
						{@render figures(step)}
					</tr>
				{/each}
			</tbody>
		</table>
		<small>Choose one to see its trend and comparison below.</small>

		<section>
			<h2>{step_name} by quarter</h2>
			{#if trend.length > 0}
				{@render chart('Days, by quarter reached', trend)}
			{:else}
				<p>No workloads have done this yet.</p>
			{/if}
		</section>

		<section>
			<h2>{step_name} by {compared.title.toLowerCase()}</h2>
			<nav aria-label="Compare by">
				{#each data.comparisons as { name, url } (name)}
					<a
						href={url}
						aria-current={name === data.options.compare_by ? 'true' : undefined}
						data-sveltekit-reset="false"
					>
						{get_facet(name).title}
					</a>
				{/each}
			</nav>
			{#if comparison.length > 0}
				{@render chart(`Days, by ${compared.title.toLowerCase()}`, comparison)}
				{#if ['cohort', 'owner', 'competitor', 'source_environment'].includes(data.options.compare_by)}
					<small>A workload with several of these counts for each.</small>
				{/if}
			{:else}
				<p>No workloads have done this yet.</p>
			{/if}
		</section>

		<section>
			<h2>In progress</h2>
			<p>
				Days in the current stage so far. These aren’t included above. Inactive
				workloads are left out.
			</p>
			{#each data.in_progress as { stage, workloads, median, count } (stage)}
				<details class="section">
					<summary>
						{get_stage_name(stage)}
						<small>
							{count === 1
								? '1 workload'
								: `${format_number(count, data.locale)} workloads`}, median
							{format_days(median)} days
						</small>
					</summary>
					<ul class="plain">
						{#each workloads as { workload, milliseconds } (workload.id)}
							<li>
								<a href={get_workload_url(workload.customer, workload)}>
									{workload.customer.name} / {workload.name ??
										'Unnamed workload'}
								</a>
								<span>{format_days(milliseconds)}</span>
							</li>
						{/each}
					</ul>
				</details>
			{:else}
				<p>Nothing is in progress.</p>
			{/each}
		</section>
	</div>
</Filters>

<style>
	table {
		width: 100%;
		border-collapse: collapse;
		background: var(--surface);
	}

	th,
	td {
		padding: var(--space_s);
		border-bottom: 1px solid var(--border);
		text-align: end;
		vertical-align: top;
		font-weight: 400;
	}

	th:first-child {
		width: 50%;
		text-align: start;
	}

	td {
		font-variant-numeric: tabular-nums;
	}

	thead th {
		color: var(--text_muted);
		font-size: var(--text_s);
	}

	.median {
		font-weight: 600;
	}

	th small {
		display: block;
	}

	.selected th {
		box-shadow: inset 3px 0 var(--accent);
	}

	.selected a,
	nav a[aria-current] {
		color: inherit;
		font-weight: 600;
		text-decoration: none;
	}

	.track {
		height: 0.5rem;
		margin-top: var(--space_xs);
	}

	.bar {
		min-width: 2px;
		height: 100%;
		border-radius: 0 4px 4px 0;
		background: var(--accent);
	}

	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space_m);
		margin-bottom: var(--space_s);
	}

	nav a {
		padding-block: var(--space_s);
	}

	summary small {
		font-weight: 400;
	}

	li {
		display: flex;
		justify-content: space-between;
		gap: var(--space_m);
		padding-bottom: var(--space_s);
	}
</style>
