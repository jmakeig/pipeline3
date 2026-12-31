<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { attribute_names } from '#lib/attributes.ts';
	import { list_facet_choices } from '#lib/facets.ts';
	import { format_number, get_currency_symbol } from '#lib/format.ts';
	import type {
		Choices,
		Facets,
		Participant,
		SearchFilters,
	} from '#lib/server/api/pipeline_api.ts';
	import type { Issue } from '#lib/server/api/result.ts';

	// Filters next to what they apply to or, on a phone, above it. They apply right away. Without
	// JavaScript, there's a button for that.

	interface Props {
		/** The page to filter */
		action: string;
		filters: SearchFilters;
		/** Those that are left out don't apply to this page. */
		facets: Partial<Facets>;
		choices: Choices;
		participants: Participant[];
		issues: Issue[];
		/** As entered, to show again if there's a problem */
		entered: Record<string, string>;
		locale: string;
		/** Whether to filter by the size and close date, which customers don't have */
		has_workload_filters?: boolean;
		/** Other parts of the address that stay the same, even after clearing the filters */
		kept?: Record<string, string>;
		/** Other fields, which come first. Gets a snippet for a field with a label and issue. */
		extra?: Snippet<
			[
				Snippet<
					[name: string, label: string, value: string, type: 'text' | 'date']
				>,
			]
		>;
		/** How many of those are filled in */
		extra_count?: number;
		children: Snippet;
	}
	let {
		action,
		filters,
		facets,
		choices,
		participants,
		issues,
		entered,
		locale,
		has_workload_filters = true,
		kept = {},
		extra,
		extra_count = 0,
		children,
	}: Props = $props();

	const { size_min, size_max, close_from, close_to } = $derived(filters);

	const shown_facets = $derived(
		list_facet_choices(choices, participants)
			.map(({ name, title, options }) => ({
				name,
				title,
				options: options.flatMap((option) => {
					const found = facets[name]?.find(
						({ value }) => value === option.value,
					);
					return found ? [{ ...option, count: found.count }] : [];
				}),
			}))
			.filter(({ options }) => options.length > 0),
	);

	const filter_count = $derived(
		extra_count +
			Object.values(filters.values).flat().length +
			[size_min, size_max, close_from, close_to].filter(
				(value) => value !== undefined,
			).length,
	);

	const clear_url = $derived.by(() => {
		const params = new URLSearchParams(
			Object.entries(kept).filter(([, value]) => value),
		);
		return params.size > 0 ? `${action}?${params}` : action;
	});

	// On a phone, the filters would otherwise push the results off the screen. A wide window always
	// shows them. They stay open while choosing several, because that doesn't load a new page.
	let is_filtering = $state(false);

	const get_issue = (name: string) =>
		issues.find(({ field }) => field === name)?.message;

	/** Applies a filter right away. Without JavaScript, there's a button for that. */
	function apply(event: Event & { currentTarget: HTMLFormElement }): void {
		const params = new URLSearchParams();
		new FormData(event.currentTarget).forEach((value, name) => {
			if (typeof value === 'string') params.append(name, value);
		});
		goto(`${action}?${params}`, { reset: false });
	}
</script>

{#snippet field(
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
			value={get_issue(name) ? entered[name] : value}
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
	<details
		class="filters"
		bind:open={
			// A problem has to be visible.
			() => is_filtering || issues.length > 0, (open) => (is_filtering = open)
		}
	>
		<summary>Filters{filter_count > 0 ? ` (${filter_count})` : ''}</summary>
		<form {action} onchange={apply} onsubmit={() => (is_filtering = false)}>
			{#each Object.entries(kept) as [name, value] (name)}
				{#if value}<input type="hidden" {name} {value} />{/if}
			{/each}
			{#if extra}
				<div class="extra">{@render extra(field)}</div>
			{/if}
			{#each shown_facets as { name, title, options } (name)}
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
							<small>{format_number(count, locale)}</small>
						</label>
					{/each}
				</fieldset>
			{/each}
			{#if has_workload_filters}<fieldset>
					<legend>Size ({get_currency_symbol(locale)})</legend>
					<div class="range">
						{@render field(
							'size_min',
							'From',
							size_min === undefined ? '' : format_number(size_min, locale),
							'text',
						)}
						{@render field(
							'size_max',
							'To',
							size_max === undefined ? '' : format_number(size_max, locale),
							'text',
						)}
					</div>
				</fieldset>
				<fieldset>
					<legend>{attribute_names.close_date}</legend>
					<div class="range dates">
						{@render field('close_from', 'From', close_from ?? '', 'date')}
						{@render field('close_to', 'To', close_to ?? '', 'date')}
					</div>
				</fieldset>
			{/if}
			<div class="actions">
				<button class="quiet">Show results</button>
				{#if filter_count > 0}
					<a href={clear_url}>Clear filters</a>
				{/if}
			</div>
		</form>
	</details>

	{@render children()}
</div>

<style>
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

	.extra {
		margin-bottom: var(--space_m);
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

	.actions {
		display: flex;
		align-items: center;
		gap: var(--space_m);
		margin-block: var(--space_m);
	}

	/* The filters take up some of the width. */
	:global(main):has(.layout) {
		max-width: 76rem;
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
